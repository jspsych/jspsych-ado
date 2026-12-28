// Error-path tests for the generic ADO timeline. failExperiment is the single
// user-visible failure surface: when the controller's update() rejects (e.g. the
// Stan worker failed to load or sampling errored), the composed on_finish must
// stamp an error row AND abort the experiment with a visible message, so a failure
// never silently continues against a stale design. It must NOT rethrow: a rejected
// jsPsych.run() renders neither the message nor runs the experiment's on_finish
// (tests/browser/controller_api.mjs checks that in real jsPsych). start() is
// synchronous by contract.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createAdoTimeline } from "../../src/ado/ado_timeline.js";

const TIMELINE_CONFIG = {
  n_trials: 2,
  testlet_size: 1,
  response_labels: { 0: "SS", 1: "LL" },
  getChoiceTrials: () => [
    {
      type: "x",
      stimulus: "s",
      __ado_is_response: true,
      on_finish: (data) => {
        data.__ado_response = 1;
      },
    },
  ],
};

const START_RESULT = {
  session_id: "s",
  trial_index: 0,
  next_design: { t_ll: 1 },
  next_designs: [{ t_ll: 1 }],
  should_stop: false,
  post_mean: null,
  post_sd: null,
};

function quietConsoleError(run) {
  const original = console.error;
  console.error = () => {};
  return Promise.resolve()
    .then(run)
    .finally(() => {
      console.error = original;
    });
}

test("an async controller.start() is rejected at timeline start (sync-start contract)", async () => {
  await quietConsoleError(() => {
    let aborted = null;
    const jsPsych = {
      abortExperiment: (html, data) => {
        aborted = { html, data };
      },
    };
    const controller = {
      start: async () => START_RESULT,
      update: async () => START_RESULT,
    };
    // Building the timeline is cheap and must not run start() (page load stays
    // unblocked); the contract is enforced when the adaptive timeline starts.
    const fragment = createAdoTimeline(jsPsych, controller, TIMELINE_CONFIG, { debug: false });
    fragment[0].on_timeline_start();
    assert.ok(aborted, "abortExperiment was called");
    assert.match(aborted.data.ado_error, /must return the initial design state synchronously/);
  });
});

test("a throwing controller.start() aborts visibly instead of crashing page setup", async () => {
  await quietConsoleError(() => {
    let aborted = null;
    const jsPsych = {
      abortExperiment: (html, data) => {
        aborted = { html, data };
      },
    };
    const controller = {
      start: () => {
        throw new Error("likelihood returned NaN");
      },
      update: async () => START_RESULT,
    };
    const fragment = createAdoTimeline(jsPsych, controller, TIMELINE_CONFIG, { debug: false });
    fragment[0].on_timeline_start();
    assert.ok(aborted, "abortExperiment was called");
    assert.match(aborted.html, /cannot continue/);
    assert.match(aborted.data.ado_error, /likelihood returned NaN/);
    // jsPsych only checks for an abort after a child has run, so the first testlet must
    // skip itself instead of rendering without a design.
    assert.equal(fragment[0].timeline[0].conditional_function(), false);
  });
});

test("a rejecting controller.update() aborts the experiment with an error row, not a hang", async () => {
  await quietConsoleError(async () => {
    let aborted = null;
    const jsPsych = {
      abortExperiment: (html, data) => {
        aborted = { html, data };
      },
    };
    const controller = {
      start: () => START_RESULT,
      update: async () => {
        throw new Error("sampling exploded");
      },
    };
    const fragment = createAdoTimeline(jsPsych, controller, TIMELINE_CONFIG, { debug: false });
    fragment[0].on_timeline_start();
    const trial = fragment[0].timeline[0].timeline[0];
    if (trial.on_start) trial.on_start(trial);

    const data = {};
    await trial.on_finish(data);
    assert.equal(data.ado_event, "error");
    assert.match(data.ado_error, /sampling exploded/);
    assert.ok(aborted, "abortExperiment was called");
    assert.match(aborted.html, /cannot continue/);
    assert.match(aborted.data.ado_error, /sampling exploded/);
  });
});

test("a design-queue underflow at trial start aborts instead of rendering a null design", async () => {
  await quietConsoleError(async () => {
    let aborted = null;
    const jsPsych = {
      abortExperiment: (html, data) => {
        aborted = { html, data };
      },
    };
    // update() returns NO next designs while more trials remain.
    const controller = {
      start: () => START_RESULT,
      update: async () => ({ ...START_RESULT, next_design: null, next_designs: [] }),
    };
    const fragment = createAdoTimeline(jsPsych, controller, TIMELINE_CONFIG, { debug: false });
    fragment[0].on_timeline_start();
    const first = fragment[0].timeline[0].timeline[0];
    await first.on_finish({});

    const second = fragment[0].timeline[1].timeline[0];
    if (second.on_start) second.on_start(second);
    assert.ok(aborted, "underflow aborts the run");
    assert.match(aborted.data.ado_error, /underflow/);
  });
});

test("failExperiment escapes the error message in the abort HTML", async () => {
  await quietConsoleError(async () => {
    let aborted = null;
    const jsPsych = {
      abortExperiment: (html, data) => {
        aborted = { html, data };
      },
    };
    const controller = {
      start: () => START_RESULT,
      update: async () => {
        throw new Error("<script>alert(1)</script> exploded");
      },
    };
    const fragment = createAdoTimeline(jsPsych, controller, TIMELINE_CONFIG, { debug: false });
    fragment[0].on_timeline_start();
    const trial = fragment[0].timeline[0].timeline[0];

    const data = {};
    await trial.on_finish(data);
    assert.ok(aborted, "abortExperiment was called");
    assert.ok(!aborted.html.includes("<script>"), "raw tags must not reach the abort HTML");
    assert.match(aborted.html, /&lt;script&gt;/);
    // The recorded data field keeps the raw message for analysis.
    assert.match(aborted.data.ado_error, /<script>/);
  });
});

test("a throwing on_finish on ANY trial of the step aborts visibly (fixation, response, feedback)", async () => {
  await quietConsoleError(async () => {
    for (const failing of ["fixation", "response", "feedback", "last"]) {
      const aborts = [];
      const jsPsych = { abortExperiment: (html, data) => aborts.push({ html, data }) };
      const controller = { start: () => START_RESULT, update: async () => START_RESULT };
      const maybeThrow = (name) => {
        if (name === failing) throw new Error(`${name} exploded`);
      };
      const fragment = createAdoTimeline(
        jsPsych,
        controller,
        {
          ...TIMELINE_CONFIG,
          getChoiceTrials: () => [
            { type: "x", on_finish: () => maybeThrow("fixation") },
            {
              type: "x",
              __ado_is_response: true,
              on_finish: (data) => {
                maybeThrow("response");
                data.__ado_response = 1;
              },
            },
            { type: "x", on_finish: () => maybeThrow("feedback") },
            { type: "x", on_finish: () => maybeThrow("last") },
          ],
        },
        { debug: false },
      );
      fragment[0].on_timeline_start();
      const rows = [];
      for (const trial of fragment[0].timeline[0].timeline) {
        const data = {};
        await trial.on_finish(data);
        rows.push(data);
        if (aborts.length) break; // real jsPsych stops the timeline here
      }
      assert.equal(aborts.length, 1, `${failing}: aborted once`);
      assert.match(aborts[0].html, /cannot continue/);
      assert.equal(rows.at(-1).ado_event, "error", `${failing}: its own row is marked`);
      assert.equal(rows.at(-1).ado_error, `${failing} exploded`);
    }
  });
});
