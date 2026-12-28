// Browser fixture test for the design strategies, testlets, and failure screen under
// jsPsych.simulate(). This is intentionally test-owned instrumentation, separate from the
// teaching demos.
import { runBrowserTest } from "./demo_helpers.mjs";

const PAGE = "/tests/browser/controller_api_fixture.html";
const STRATEGIES = ["ado", "random"];

async function runFixture(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  const handle = await page.waitForFunction(
    () => {
      const state = window.__controllerApiResult;
      return state && (state.error || state.ended) ? state : false;
    },
    { timeout: 60000, polling: 100 },
  );
  return handle.jsonValue();
}

await runBrowserTest("controller-api fixture", async ({ page, base, note }) => {
  for (const strategy of STRATEGIES) {
    const url = `${base}${PAGE}?strategy=${strategy}`;
    console.log(`  [${strategy}] ${url}`);
    const result = await runFixture(page, url);

    note(
      !result.error,
      result.error
        ? `${strategy}: ${result.error}`
        : `${strategy}: completed without controller error`,
    );
    if (result.error) continue;
    note(result.rows === 2, `${strategy}: two adaptive rows recorded (got ${result.rows})`);
    note(
      result.choice === 1,
      `${strategy}: mapped jsPsych response recorded as choice 1 (got ${result.choice})`,
    );
    note(
      result.choice_label === "Later",
      `${strategy}: inferred choice label is Later (got ${result.choice_label})`,
    );
    note(result.has_design, `${strategy}: row carries ado_design`);
    note(
      result.model_id === "hyperbolic",
      `${strategy}: model_id is hyperbolic (got ${result.model_id})`,
    );
    note(
      result.design_strategy === strategy,
      `${strategy}: design_strategy is ${strategy} (got ${result.design_strategy})`,
    );
    note(
      typeof result.post_mean_k === "number",
      `${strategy}: posterior populated (k mean=${result.post_mean_k})`,
    );
    note(
      typeof result.selection_time_ms === "number" && result.selection_time_ms >= 0,
      `${strategy}: selected-design timing recorded (${result.selection_time_ms} ms)`,
    );
  }

  // Testlet rows are completed after their own trial has finished, so this needs real jsPsych.
  const testlet = await runFixture(page, `${base}${PAGE}?testlet=2`);
  note(!testlet.error, `testlet + feedback: ${testlet.error ?? "completed without error"}`);
  const rows = testlet.all_rows ?? [];
  note(rows.length === 4, `testlet + feedback: four adaptive rows (got ${rows.length})`);
  note(
    rows.every((r) => r.ado_event === "update" && Number.isFinite(r.post_mean_k)),
    "testlet + feedback: every row carries its posterior",
  );
  note(
    rows.every(({ stimulus, ado_design: d }) =>
      stimulus.startsWith(`${d.r_ss} now or ${d.r_ll} in ${d.t_ll} days`),
    ),
    "testlet + feedback: each recorded design is the one that was shown",
  );

  // A failure must reach the participant and still run the experiment's on_finish. These log
  // console errors on purpose, so they get a page without the runner's diagnostics.
  const failure_page = await page.browser().newPage();
  const uncaught = [];
  failure_page.on("pageerror", (error) => uncaught.push(String(error)));
  for (const [fail, message] of [
    ["response", "response handler exploded"],
    ["feedback", "feedback handler exploded"],
    ["model", "Failed to fetch dynamically imported module"],
  ]) {
    const failed = await runFixture(failure_page, `${base}${PAGE}?fail=${fail}`);
    note(failed.done, `fail=${fail}: the experiment's on_finish ran (${failed.error ?? "ok"})`);
    note(
      Boolean(failed.screen?.includes("cannot continue") && failed.screen.includes(message)),
      `fail=${fail}: the abort message is on screen (got ${JSON.stringify(failed.screen)})`,
    );
  }
  note(
    uncaught.length === 0,
    `failures stay handled (uncaught: ${uncaught.join(" | ") || "none"})`,
  );
});
