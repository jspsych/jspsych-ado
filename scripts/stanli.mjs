// core/stanli is the @seantalts/stanli release named in package.json plus core/stanli/jspsych-ado.patch, nothing else.
//   node scripts/stanli.mjs           fails if that is not true
//   node scripts/stanli.mjs --write   makes it true, after `npm install --save-dev --save-exact @seantalts/stanli@x.y.z`
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const release = join(import.meta.dirname, "../node_modules/@seantalts/stanli");
const ours = join(import.meta.dirname, "../core/stanli");
const right = mkdtempSync(join(tmpdir(), "release-plus-patch-"));
process.on("exit", () => rmSync(right, { recursive: true }));

cpSync(ours, right, { recursive: true });
for (const file of ["worker.js", "stanli.js", "stanli-compiler.js", "stanli.wasm", "LICENSE"])
  cpSync(join(release, file), join(right, file));
cpSync(join(release, "index.mjs"), join(right, "index.js")); // some servers, such as JATOS before 3.12, do not know .mjs
execFileSync("git", ["apply", "jspsych-ado.patch"], { cwd: right });
if (process.argv.includes("--write")) cpSync(right, ours, { recursive: true });
execFileSync("diff", ["-rq", ours, right], { stdio: "inherit" });
