// Real pages in headless Chrome: the scenarios, every demo, and the published files. jsPsych and its plugins come from
// unpkg, as in a real study.
import test, { after, describe } from "node:test";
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

/** Serve a folder as it is, on a port of its own (so each one is another origin); resolves to its address. */
async function serve(folder) {
  const server = await preview({
    root: folder,
    logLevel: "error",
    appType: "mpa", // or a missing file would be the start page
    build: { outDir: "." },
    preview: { host: "127.0.0.1", port: 0, cors: true },
  });
  after(() => server.close());
  return server.resolvedUrls.local[0];
}

const args = process.env.CI ? ["--no-sandbox"] : [];
const browser = await puppeteer.launch({ args, pipe: true }); // pipe: Chrome ends when this process does
after(() => browser.close());
const here = await serve(root);

/** Open a page, wait until it sets window.outcome, and expect "ok" and no errors. */
async function passes(address, prepare) {
  const page = await browser.newPage({ type: "window" }); // a tab behind another one is slowed down
  page.setDefaultTimeout(120000); // GitHub's computers need up to four times as long as a laptop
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
  const { setTimeout, performance } = window;
  const now = performance.now.bind(performance);
  window.setTimeout = (callback, ms) => setTimeout(callback, ms / 20);
  performance.now = () => 20 * now(); // so that a response time is the simulated one
  let real;
  Object.defineProperty(window, "initJsPsych", {
    set: (init) => (real = init),
    get: () => (options) => {
      const jsPsych = real(options);
      jsPsych.randomization.setSeed("demo");
      if (window.jsPsychRdk)
        // has no simulation mode of its own
        jsPsychRdk.prototype.simulate = function (trial, mode, options, on_load) {
          on_load();
          this.trial(jsPsych.getDisplayElement(), trial);
          jsPsych.pluginAPI.pressKey(
            jsPsych.randomization.sampleWithReplacement(trial.choices, 1)[0],
            700,
          );
        };
      const { run, simulate } = jsPsych; // simulate() calls this.run()
      jsPsych.run = async (timeline) => {
        jsPsych.run = run;
        await simulate.call(jsPsych, timeline, location.hash.slice(1) || "visual");
        const rows = jsPsych.data.get().values();
        const has_dots = Boolean(document.querySelector("posterior-dots"));
        // Above 0: without data.correct, all answers in random_dot_motion would be errors, so negative.
        window.outcome =
          rows.find((row) => row.ado_error)?.ado_error ??
          (rows.some((row) => row.ado_rhat && row.ado_response > 0) &&
          has_dots === location.search.includes("dots")
            ? "ok"
            : document.body.innerText);
      };
      return jsPsych;
    },
  });
}

/** Runs in the page instead: demos/simulated_study.js has reported about the first participant. */
function report() {
  setInterval(() => {
    const text = document.querySelector("simulated-study")?.shadowRoot.textContent;
    if (/1 of 40 so far|cannot continue/.test(text))
      window.outcome = text.includes("How close are the estimates?") ? "ok" : text;
  }, 50);
}

describe("demos", { concurrency: 4 }, () => {
  for (const entry of readdirSync(join(root, "demos"), { withFileTypes: true }))
    if (entry.isDirectory())
      test(entry.name, () => passes(`${here}demos/${entry.name}/`, simulate));
  test("posterior_dots.js", () => passes(`${here}demos/delay_discounting/?dots=1`, simulate));
  test("simulated_study.js", () => passes(`${here}demos/delay_discounting/?simulate=1`, report));
  test("random_dot_motion with the simulated participant of its guide", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "jspsych-ado-"));
    t.after(() => rmSync(folder, { recursive: true }));
    const guide = read("docs/docs/guides/response-times.mdx");
    const [instead] = guide.match(/type: jsPsychHtmlKeyboardResponse, \/\/ for the test[^`]*/);
    const demo = read("demos/random_dot_motion/index.html").replace("../../", here);
    const page = demo.replace("type: jsPsychRdk,", () => instead);
    assert.notEqual(page, demo);
    writeFileSync(join(folder, "index.html"), page.replace("trials: 40", "trials: 5"));
    await passes(`${pathToFileURL(join(folder, "index.html")).href}#data-only`, simulate);
  });
});

test("one version number everywhere", () => {
  for (const file of ["README.md", "src/preload.js", "demos/delay_discounting_tutorial/index.html"])
    for (const [, found] of read(file).matchAll(/(?:jspsych-ado@|VERSION = ")([\w.-]+)/g))
      assert.equal(found, version, `${file} has ${found}, package.json has ${version}`);
});

test("the published files", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "jspsych-ado-"));
  t.after(() => rmSync(folder, { recursive: true }));
  execFileSync("npm", ["install", "-C", folder, "--install-links", "--legacy-peer-deps", root]);

  await t.test("the README's first example, opened as a file, loads them from a CDN", async () => {
    const [, page] = read("README.md").match(/```html\n([\s\S]*?)```/);
    const recipes = [...read("README.md").matchAll(/```js\n([^`]*getURLVariable[^`]*)```/g)];
    assert.equal(recipes.length, 2);
    const lines = recipes.map(([, code]) => code).join("");
    const cdn = `https://unpkg.com/jspsych-ado@${version}/`;
    assert.ok(page.includes(cdn), `the example does not load ${cdn}`);
    const study = join(folder, "study.html");
    const published = await serve(join(folder, "node_modules/jspsych-ado"));
    writeFileSync(study, page.replace("  jsPsych.run(", `${lines}$&`).replaceAll(cdn, published));
    await passes(`${pathToFileURL(study).href}?dots=1`, simulate);
    await passes(`${pathToFileURL(study).href}?simulate=1`, report);
  });

  await t.test("build with Vite", async () => {
    cpSync(join(root, "tests/browser/page.html"), join(folder, "index.html"));
    const script = read("tests/browser/scenarios.js").replace("../../src/index.js", "jspsych-ado");
    writeFileSync(join(folder, "scenarios.js"), script);
    await build({ root: folder, logLevel: "error" });
    await passes(`${await serve(join(folder, "dist"))}?run=basic&jspsych=${jspsych}`);
  });
});
