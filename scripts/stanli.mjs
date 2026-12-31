// core/stanli is the @seantalts/stanli release named in package.json plus core/stanli/jspsych-ado.patch, nothing else.
//   node scripts/stanli.mjs           fails if that is not true
//   node scripts/stanli.mjs --write   makes it true, after `npm install --save-dev --save-exact @seantalts/stanli@x.y.z`
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const ours = join(root, "core/stanli/");
const patched = mkdtempSync(join(tmpdir(), "stanli-"));
process.on("exit", () => rmSync(patched, { recursive: true }));

cpSync(join(root, "node_modules/@seantalts/stanli"), patched, { recursive: true });
execFileSync("patch", ["-p1", "-s", "-d", patched, "-i", ours + "jspsych-ado.patch"], {
  stdio: "inherit",
});

for (const file of [
  "index.mjs",
  "worker.js",
  "stanli.js",
  "stanli-compiler.js",
  "stanli.wasm",
  "LICENSE",
]) {
  const right = join(patched, file);
  const copy = file.replace(".mjs", ".js"); // some servers, such as JATOS before 3.12, do not know .mjs
  if (process.argv.includes("--write")) cpSync(right, ours + copy);
  else if (!readFileSync(right).equals(readFileSync(ours + copy)))
    throw new Error(`core/stanli/${copy} is not the published one plus our patch.`);
}
