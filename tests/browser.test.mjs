// Real pages in headless Chrome: the scenarios, every demo, and the published files. jsPsych and its plugins come from
// unpkg, as in a real study.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { build, preview } from "vite";
import * as scenarios from "./browser/scenarios.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(root, file), "utf8");
const { version } = JSON.parse(read("package.json"));
const jspsych = JSON.parse(read("node_modules/jspsych/package.json")).version;

const servers = [];
/** Serve a folder as it is, on a port of its own (so each one is another origin); resolves to its address. */
async function serve(folder) {
  const server = await preview({
    root: folder,
    logLevel: "error",
    appType: "mpa", // or a missing file would be the start page
    build: { outDir: "." },
    preview: { host: "127.0.0.1", port: 0, cors: true },
  });
  servers.push(server);
  return server.resolvedUrls.local[0];
}

let browser, here;
before(async () => {
  browser = await puppeteer.launch({ args: process.env.CI ? ["--no-sandbox"] : [] });
  here = await serve(root);
});
after(async () => {
  await browser.close();
  await Promise.all(servers.map((server) => server.close()));
});

/** Open a page, wait until it sets window.outcome, and expect "ok" and no errors. */
async function passes(address, prepare) {
  const page = await browser.newPage({ type: "window" }); // a tab behind another one is slowed down
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (prepare) await page.evaluateOnNewDocument(prepare);
  await page.goto(address);
  await page
    .waitForFunction(() => window.outcome, { polling: 50 })
    .catch((error) => errors.push(error.message));
  const outcome = await page.evaluate(() => window.outcome ?? document.body.innerText);
  await page.close();
  assert.deepEqual({ outcome, errors }, { outcome: "ok", errors: [] });
}

// The installed jsPsych decides the version, so that an update of the dependency tests the new release.
const scenario = (run, version = jspsych) =>
  passes(`${here}tests/browser/page.html?run=${run}&jspsych=${version}`);
for (const run of Object.keys(scenarios)) test(`scenario: ${run}`, () => scenario(run));
test("the oldest supported jsPsych", () => scenario("interleaved", "8.4.0"));

/** Lets jsPsych's own simulation answer an unchanged experiment, 20 times as fast, and with the same answers each time. */
function simulate() {
  const { setTimeout } = window;
  window.setTimeout = (callback, ms) => setTimeout(callback, ms / 20);
  let real;
  Object.defineProperty(window, "initJsPsych", {
    set: (init) => (real = init),
    get: () => (options) => {
      const jsPsych = real(options);
      jsPsych.randomization.setSeed("demo");
      const { run, simulate } = jsPsych; // simulate() calls this.run()
      jsPsych.run = async (timeline) => {
        jsPsych.run = run;
        await simulate.call(jsPsych, timeline, "visual");
        const rows = jsPsych.data.get().values();
        window.outcome =
          rows.find((row) => row.ado_error)?.ado_error ??
          (rows.some((row) => row.ado_rhat) ? "ok" : document.body.innerText);
      };
      return jsPsych;
    },
  });
}

test("demos", { concurrency: 4 }, (t) =>
  Promise.all(
    readdirSync(join(root, "demos"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== "shared")
      .map(({ name }) => t.test(name, () => passes(`${here}demos/${name}/`, simulate))),
  ),
);

test("one version number everywhere", () => {
  for (const file of ["README.md", "src/preload.js", "demos/delay_discounting_tutorial/index.html"])
    for (const [, found] of read(file).matchAll(/(?:jspsych-ado@|VERSION = ")([\w.-]+)/g))
      assert.equal(found, version, `${file} has ${found}, package.json has ${version}`);
});

test("the published files", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "jspsych-ado-"));
  t.after(() => rmSync(folder, { recursive: true }));
  execFileSync("npm", [
    "install",
    "--prefix",
    folder,
    "--install-links",
    "--legacy-peer-deps",
    root,
  ]);

  await t.test("the README's first example, opened as a file, loads them from a CDN", async () => {
    const [, page] = read("README.md").match(/```html\n([\s\S]*?)```/);
    const cdn = `https://unpkg.com/jspsych-ado@${version}/`;
    assert.ok(page.includes(cdn), `the example does not load ${cdn}`);
    const study = join(folder, "study.html");
    writeFileSync(study, page.replace(cdn, await serve(join(folder, "node_modules/jspsych-ado"))));
    await passes(pathToFileURL(study).href, simulate);
  });

  await t.test("build with Vite", async () => {
    cpSync(join(root, "tests/browser/page.html"), join(folder, "index.html"));
    const script = read("tests/browser/scenarios.js").replace("../../src/index.js", "jspsych-ado");
    writeFileSync(join(folder, "scenarios.js"), script);
    await build({ root: folder, logLevel: "error" });
    await passes(`${await serve(join(folder, "dist"))}?run=basic&jspsych=${jspsych}`);
  });
});
