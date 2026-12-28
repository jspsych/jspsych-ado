// What a participant's browser does in each situation. Every export is one test; it throws if something is wrong.
import { createADO, models } from "../../src/index.js";

const designs = { t_ss: 0, t_ll: [5, 30, 90], r_ss: [20, 40, 60], r_ll: 80 };
const numbers = {
  model: models.magnitude_estimation,
  designs: { s: [1, 10, 100, 1000] },
  responses: { min: -5, max: 14 },
};
const make = (jsPsych, options) =>
  createADO(jsPsych, {
    model: models.hyperbolic,
    designs,
    stop: { trials: 6 },
    sampler: { warmup: 200, samples: 200 },
    seed: 7,
    ...options,
  });

const question = (design) => `$${design.r_ss} now, or $${design.r_ll} in ${design.t_ll} days?`;
const choice = (ado, options) => ({
  type: jsPsychHtmlButtonResponse,
  stimulus: () => question(ado.design),
  choices: ["Now", "Later"],
  on_finish: (data) => ado.update(data.response),
  ...options,
});
const note = (stimulus) => ({ type: jsPsychHtmlKeyboardResponse, stimulus, trial_duration: 20 });
const until_done = (ado, ...timeline) => ({ timeline, loop_function: () => !ado.done });

const choices = (jsPsych) =>
  jsPsych.data.get().filter({ trial_type: "html-button-response" }).values();
const shown = () => document.querySelector("#jspsych-html-button-response-stimulus").innerText;
const screen = () => document.body.innerText.trim();

function same(actual, expected) {
  const [got, wanted] = [actual, expected].map((value) => JSON.stringify(value));
  if (got !== wanted) throw new Error(`got ${got}, not ${wanted}; screen: ${screen()}`);
}
function says(text, message) {
  if (!message.test(text)) throw new Error(`expected ${message}, got: ${text}`);
}
function measured(ado, truth) {
  const estimate = ado.estimate();
  for (const [name, value] of Object.entries(truth)) {
    const { mean, sd } = estimate[name];
    if (!(Math.abs(mean - value) < 3 * sd && sd < value / 2))
      throw new Error(`${name} = ${mean} (SD ${sd}), not ${value}`);
  }
}

/** Fixation, choice and feedback: what was on the screen is what is saved, and the whole run can be saved. */
export async function basic() {
  let finished = 0;
  const [waiting, asked, told] = [[], [], []];
  const jsPsych = initJsPsych({ on_trial_finish: () => finished++ });
  const ado = make(jsPsych, { designs: { ...designs, items: [[3, 1, 2]] } });
  const preload = {
    ...ado.preload({ message: "One moment" }),
    on_load: () => waiting.push(screen()),
  };
  const trial = choice(ado, {
    data: { items: () => ado.design.items }, // the same column that update() saves
    simulation_options: ado.simulate({ nonsense: 1 }), // has no effect when people take part
    on_load: () => {
      asked.push(shown());
      ado.design.items.sort(); // changes a copy, as the next line does
      ado.history.length = 0;
    },
  });
  const feedback = note(() => `${told.push(question(ado.history.at(-1).design))}`);
  const save = { type: jsPsychCallFunction, func: () => ado.toJSON() };
  const practice = { timeline: [] }; // switched off
  await jsPsych.run([preload, practice, until_done(ado, note("+"), trial, feedback), save]);

  same([waiting, finished], [["One moment"], 20]);
  const rows = choices(jsPsych);
  same([rows.map(question), told], [asked, asked]);
  same(
    rows.map((row) => [row.ado_trial, row.items, row.post_sd_k > 0]),
    [1, 2, 3, 4, 5, 6].map((n) => [n, [3, 1, 2], true]),
  );
  const saved = JSON.parse(JSON.stringify(jsPsych.data.get().last(1).values()[0].value));
  same([saved.stop_reason, saved.history.length, saved.estimate.k.sd > 0], ["trials", 6, true]);
  says(saved.config.model, /target \+= sum\(log_lik\)/);
}

/** jsPsych's own examples are written with braces and no return: the author must hear of it before any participant. */
export async function promise_not_returned() {
  for (const on_finish of [
    (ado, data) => void ado.update(data.response),
    (ado, data) => void ado.update(data.response).then(() => {}),
    (ado, data) => void setTimeout(() => ado.update(data.response)), // for example after saving the data
    // On a slower device, the update would not be done by then.
    async (ado, data) => {
      ado.update(data.response);
      while (!ado.trial_count) await new Promise((resolve) => setTimeout(resolve, 10));
    },
  ]) {
    const jsPsych = initJsPsych();
    const ado = make(jsPsych);
    const trial = choice(ado, { on_finish: (data) => on_finish(ado, data) });
    await jsPsych.run([ado.preload(), until_done(ado, trial)]);
    same(choices(jsPsych).filter((row) => "rt" in row).length, 1);
    says(screen(), /Return its promise/);
    says(choices(jsPsych)[0].ado_error, /Return its promise/);
  }
}

/** preload() forgotten: the author must hear of it even if the model was ready in time. */
export async function preload_forgotten() {
  const jsPsych = initJsPsych();
  const ado = make(jsPsych);
  await make(jsPsych).ready();
  await make(jsPsych).ready(); // `ado` was first, so it is ready by now
  says(await jsPsych.run([choice(ado)]).catch((error) => error.message), /Put ado\.preload\(\)/);
}

/** Two of our procedures and one of jsPsych's own staircases, interleaved by jsPsych. */
export async function interleaved() {
  const jsPsych = initJsPsych();
  const a = make(jsPsych, { label: "a", stop: { trials: 3 } });
  const b = make(jsPsych, { label: "b", stop: { trials: 2 } });
  const stairs = jsPsych.adaptive.createStaircase({ start_level: 5, stop: { trials: 2 } });
  const tracks = jsPsych.adaptive.createInterleaved([a, b, stairs]);
  const asked = [];
  const trial = choice(a, {
    stimulus: () => {
      const { level } = tracks.next();
      return typeof level === "number" ? "stairs" : question(level);
    },
    on_load: () => asked.push(shown()),
    on_finish: (data) => tracks.update(data.response === 1),
  });
  await jsPsych.run([a.preload(), b.preload(), until_done(tracks, trial)]);
  same([a.trial_count, b.trial_count, stairs.trial_count], [3, 2, 2]);
  same(
    choices(jsPsych).map((row) => (row.ado_label ? question(row) : "stairs")),
    asked,
  );
}

/** Nobody answers in time: the trial counts, teaches nothing, and the study goes on. */
export async function missed_responses() {
  const jsPsych = initJsPsych();
  const ado = make(jsPsych, { ...numbers, stop: { trials: 3 } });
  const trial = choice(ado, {
    stimulus: "?",
    choices: [],
    trial_duration: 30,
    on_finish: (data) => ado.update(data.rt / 1000),
  });
  await jsPsych.run([ado.preload(), until_done(ado, trial)]);
  same(
    ado.history.map(({ response, error }) => ({ response, error })),
    [{ response: null }, { response: null }, { response: null }],
  );
}

/** The author ends the experiment, or only this block, during an adaptive trial: their message and timeline stay. */
export async function ended_early() {
  const during = (action) => ({ choices: [], on_load: () => setTimeout(action, 50) });
  let jsPsych = initJsPsych();
  let ado = make(jsPsych);
  const withdraw = {
    ...during(() => jsPsych.abortExperiment("Your code is ABC123")),
    on_finish: (data) => ado.update(data.response === 1), // no answer is not a wrong answer
  };
  await jsPsych.run([ado.preload(), choice(ado, withdraw)]);
  same([screen(), ado.trial_count], ["Your code is ABC123", 0]);
  const again = make(jsPsych); // repeats a saved run on the same page
  await again.ready();
  await again.update(1);
  same(again.trial_count, 1);

  const answered = (data) => {
    delete data.rt; // some plugins record none
    jsPsych.abortCurrentTimeline();
    return ado.update(data.response);
  };
  for (const [options, trials] of [
    [during(() => (jsPsych.abortCurrentTimeline(), jsPsych.finishTrial())), 0],
    [{ on_finish: answered }, 1],
  ]) {
    let went_on = false;
    jsPsych = initJsPsych();
    ado = make(jsPsych);
    const questionnaire = { ...note("thanks"), on_start: () => (went_on = true) };
    await jsPsych.run([ado.preload(), until_done(ado, choice(ado, options)), questionnaire]);
    same([went_on, ado.trial_count], [true, trials]);
  }
}

/** The author ends the wait for the model and goes on without it: if it then fails, no later trial is ended. */
export async function given_up() {
  const jsPsych = initJsPsych();
  const ado = make(jsPsych, { model: "nope.stan" });
  const failure = ado.ready().catch((error) => error.message);
  const func = (done) => failure.then((message) => setTimeout(done, 50, message));
  await jsPsych.run([
    { ...ado.preload(), on_load: () => jsPsych.finishTrial() },
    { type: jsPsychCallFunction, async: true, func },
  ]);
  says(jsPsych.data.get().values().at(-1).value, /nope\.stan could not be loaded/);
  same(screen(), "");
}

/** A mistake in the model is on the screen, in the compiler's own words, and in the data. */
export async function model_errors() {
  const code = await (await fetch(models.hyperbolic)).text();
  for (const [model, message] of [
    [code.replace("real<lower=0> k;", "real<lower=0> k"), /Ill-formed[^]*real<lower=0> k /],
    ["nope.stan", /nope\.stan could not be loaded \(error 404\)/],
  ]) {
    const jsPsych = initJsPsych();
    const ado = make(jsPsych, { model });
    await jsPsych.run([ado.preload(), choice(ado)]);
    says(screen(), message);
    says(jsPsych.data.get().values()[0].ado_error, message);
  }
}

/** A mistake in the experiment gives an instruction, not a wrong design, and the data are still delivered. */
export async function experiment_errors() {
  for (const [options, message] of [
    [(ado) => ({ on_finish: () => ado.update("Later") }), /needs one of 0, 1.*got "Later"/],
    [() => ({ data: { r_ss: "mine" } }), /already has a column called r_ss/],
  ]) {
    let last;
    const jsPsych = initJsPsych({ on_finish: (data) => (last = data.values().at(-1)) });
    const ado = make(jsPsych);
    await jsPsych.run([ado.preload(), until_done(ado, choice(ado, options(ado)))]);
    says(screen(), message);
    says(last.ado_error, message);
    same([ado.stop_reason, choices(jsPsych).length], ["error", 1]);
  }
}

/** An endless fit, and a response that the model calls impossible: the participant goes on, and later fits work. */
export async function failed_fits() {
  const code = await (await fetch(models.hyperbolic)).text();
  const model = code
    .replace("data {", "data { int answered;")
    .replace(
      "parameters {",
      "transformed data { while (answered > 0 && y[1] == 1) { } } parameters {",
    )
    .replace("log_lik[n] = ", "log_lik[n] = y[n] == 1 ? negative_infinity() : ");
  const jsPsych = initJsPsych();
  const ado = make(jsPsych, { model });
  const { timeout } = AbortSignal; // 1 ms instead of 30 s, but only for the fit after the first trial, the endless one
  const limits = [];
  AbortSignal.timeout = (ms) => {
    limits.push(ms / 1000);
    return timeout.call(AbortSignal, ado.trial_count || ms > 30000 ? ms : 1);
  };
  const answers = [1, 0, 1, 0, 0, 0];
  const on_finish = () => ado.update(answers[ado.trial_count]);
  await jsPsych.run([ado.preload(), until_done(ado, choice(ado, { on_finish }))]);
  same(
    choices(jsPsych).map((row) => Boolean(row.ado_error)),
    [true, false, true, false, false, false],
  );
  // Before each fit, 300 s to load the engine again: a timeout ends the workers.
  same(limits, [300, 300, ...answers.flatMap(() => [300, 30])]);
  const sd = ado.history.map((trial) => trial.estimate.k.sd);
  same([sd[1] === sd[0], sd[2] === sd[1], sd[3] === sd[2]], [false, true, false]);
}

/** A simulated participant who follows the model is measured correctly, also if the buttons change places. */
export async function simulated_choices() {
  const jsPsych = initJsPsych();
  jsPsych.randomization.setSeed("simulated");
  const r_ss = [5, 10, 20, 30, 40, 50, 60, 70, 75];
  const ado = make(jsPsych, { designs: { ...designs, r_ss }, stop: { trials: 40 }, sampler: {} });
  const truth = { k: 0.02, tau: 0.5 };
  const trial = choice(ado, { simulation_options: ado.simulate(truth) });
  const other_way_round = choice(ado, {
    simulation_options: ado.simulate(truth, (y) => ({ response: 1 - y })),
    on_finish: (data) => ado.update(1 - data.response),
  });
  await jsPsych.simulate([ado.preload(), until_done(ado, trial, other_way_round)], "data-only");
  measured(ado, truth);
}

/** The same if the response is a number, here a reaction time. */
export async function simulated_numbers() {
  const jsPsych = initJsPsych();
  jsPsych.randomization.setSeed("simulated");
  const ado = make(jsPsych, { ...numbers, stop: { trials: 40 }, sampler: {} });
  const truth = { loga: 1, b: 0.6, sigma: 0.3 };
  const trial = choice(ado, {
    stimulus: "?",
    simulation_options: ado.simulate(truth, (y) => ({ rt: 1000 * y })),
    on_finish: (data) => ado.update(data.rt / 1000),
  });
  await jsPsych.simulate([ado.preload(), until_done(ado, trial)], "data-only");
  measured(ado, truth);
}

/** simulate() with the buttons the wrong way round would make the study look worse than it is. */
export async function simulation_mistake() {
  const jsPsych = initJsPsych();
  const ado = make(jsPsych);
  const simulation_options = ado.simulate({ k: 0.02, tau: 0.5 }, (y) => ({ response: 1 - y }));
  await jsPsych.simulate([ado.preload(), choice(ado, { simulation_options })], "data-only");
  says(screen(), /simulated participant's response was y = \d, but/);
}
