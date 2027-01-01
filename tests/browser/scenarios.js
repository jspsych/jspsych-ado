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
  says(jsPsych.data.get().values().at(-1).value, /nope\.stan could not be loaded \(error 404\)/);
  same(screen(), "");
}

/** A mistake in the model is on the screen, in the compiler's own words, and in the data. */
export async function model_errors() {
  const code = await (await fetch(models.hyperbolic)).text();
  const jsPsych = initJsPsych();
  const ado = make(jsPsych, { model: code.replace("real<lower=0> k;", "real<lower=0> k") });
  await jsPsych.run([ado.preload(), choice(ado)]);
  says(screen(), /Ill-formed[^]*real<lower=0> k /);
  says(jsPsych.data.get().values()[0].ado_error, /^error: Syntax error[^]*real<lower=0> k /);
}

/** A mistake in the experiment gives an instruction, not a wrong design, and the data are still delivered. */
export async function experiment_errors() {
  let last;
  const jsPsych = initJsPsych({ on_finish: (data) => (last = data.values().at(-1)) });
  const ado = make(jsPsych);
  const trial = choice(ado, { data: { r_ss: "mine" } });
  await jsPsych.run([ado.preload(), until_done(ado, trial)]);
  const message = /already has a column called r_ss/;
  says(screen(), message);
  says(last.ado_error, message);
  same([ado.stop_reason, choices(jsPsych).length], ["error", 1]);
}

/** An endless fit, and a response that the model calls impossible: the participant goes on, and later fits work. */
export async function failed_fits() {
  const code = await (await fetch(models.hyperbolic)).text();
  const model = code
    .replace("data {", "data { int answered;")
    .replace(
      "parameters {",
      "transformed data { while (N == 1 && answered == 1 && y[1] == 1) { } } parameters {",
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
  // Two runs in preload(), then one per trial. After a failed one, 300 s to load the engine again.
  same(limits, [300, 300, 30, 300, 30, 30, 300, 30, 30, 30]);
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

/** The same if the response is a number, here a response time. */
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

/** demos/posterior_dots.js: the piles are the draws, and no more dots than necessary are marked as moved. */
export async function dots() {
  const { posteriorDots } = await import(`${origin}/demos/posterior_dots.js`);
  const ado = { trial_count: 0, history: [] };
  posteriorDots(ado);
  for (const [[high, low, f = Number], y, text, median, moved] of [
    [[1, 0], "", "0\n1\nb\n95%: 0.024 to 0.976", 88.2, 0],
    [[0.5, 0], 0.333333, "0\n1\nb\n95%: 0.012 to 0.488", 44.2, 49],
    [[1.1, 0], 0.666667, "0\nnew axis\n1.1\nb\n95%: 0.0265 to 1.07", 88.2, 53],
    [[1.14, -0.01], 1, "0\n1.1 \u2192\nb\n95%: 0.0177 to 1.11", 92.2, 10],
    [[-2, -7, Math.exp], 1.33333, "0.000912\nnew axis, log\n0.135\nb\n95%: 0.00103 to 0.12", 88.2, 88], // prettier-ignore
    [[1005, 995], 1.66667, "995\nnew axis\n1005\nb\n95%: 995 to 1005", 88.2, 100],
    [[1005, 994.6], 2, "\u2190 995\n1005\nb\n95%: 995 to 1005", 84.2, 9],
    [[1005, 993], 2.33333, "993\nnew axis\n1005\nb\n95%: 993 to 1005", 88.2, 17],
    [[440.5, 439.9], 2.66667, "439.9\nnew axis\n440.5\nb\n95%: 439.9 to 440.5", 88.2, 100],
    [[1, -0.002, Math.sqrt], 3, "0.00283\nnew axis\n1\nb\n95%: 0.155 to 0.988 (1% NaN)", 124.2, 100], // prettier-ignore
    [[0, 0], 3.33333, "0\nnew axis\n0\nb\n95%: 0 to 0", 0.2, 100],
    [[1, 0], 3.66667, "0\nnew axis\n1\nb\n95%: 0.024 to 0.976", 88.2, 99],
    [[NaN, NaN]],
  ]) {
    // Not sorted, because Stan's draws are not.
    const b = Float64Array.from({ length: 500 }, (_, i) => f(high - ((high - low) * i) / 499));
    ado.draws = () => ({ a: [3], b });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const root = document.querySelector("posterior-dots").shadowRoot;
    const figure = root.querySelector("figure:last-child");
    same(figure.hidden, !text);
    if (!text) break;
    const [title, design] = root.querySelectorAll("b, div");
    const answer = `Trial ${ado.trial_count}: y = ${y}`;
    same(title.innerText, y ? answer : "Before the first answer: the priors");
    same(design.innerText, y && `x\u00a0${y}`);
    same(figure.innerText, `${text}\nat first: 0.024 to 0.976`);
    const x = [...figure.querySelectorAll("rect")].map((rect) => parseFloat(rect.style.x));
    const marks = figure.querySelectorAll(".moved").length;
    const points = figure.querySelector("path").getAttribute("d").match(/M-?\d/g)?.length ?? 0;
    same([x.sort((a, b) => a - b)[50], marks, points], [median, moved, moved]);
    const third = ++ado.trial_count / 3;
    ado.history.push({ trial: ado.trial_count, design: { x: third }, response: third });
  }
}

/** demos/simulated_study.js: participants from the priors of a right, an ambiguous and a wrong model. */
export async function simulated_study() {
  const { simulatedStudy } = await import(`${origin}/demos/simulated_study.js`);
  const jsPsych = initJsPsych();
  const study = async (mean, ends, prior) => {
    const model = `
      data { int<lower=0> N; vector[N] x; vector[N] y; }
      parameters { vector<lower=-5, upper=5>[2] a; }
      model { a ~ std_normal(); y ~ normal(${mean}, 0.1); }
      generated quantities {
        real noise = 0.1;
        vector[N] log_lik;
        for (n in 1:N) log_lik[n] = normal_lpdf(y[n] | ${mean.replace("x", "x[n]")}, noise);
      }`;
    const ado = make(jsPsych, {
      model,
      designs: { x: [-1, 0, 1, 2], side: ["left", "right"] },
      responses: { min: -9, max: 9 },
      stop: { trials: 9, sd: { "a.1": 0.05, "a.2": 0.05 }, min_trials: 2 },
    });
    if (prior) ado.draws = () => prior;
    simulatedStudy(jsPsych, ado, 6);
    const main = [...document.querySelectorAll("simulated-study")].at(-1).shadowRoot.lastChild;
    while (!ends.test(main.innerText)) await new Promise((resolve) => setTimeout(resolve, 50));
    return main;
  };

  // Each of these six takes part once. The third one cannot answer: 9 is outside the limits.
  const right = await study("a[1] + a[2] * x", /^5 participants/m, {
    "a.1": [-1, -0.6, -0.2, 0.2, 0.6, 1],
    "a.2": [0.5, -1.5, 9, 1, -0.5, 1.5],
    noise: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
  });
  says(right.innerText, /ended early, the first after \d trials\. 1 more could not answer\./);
  says(right.innerText, /^Yes: the chains agree/m);
  const [trials, ...rows] = [...right.querySelectorAll("main > table tr")].map((row) =>
    row.innerText.split("\t"),
  );
  same(trials, ["Trials", "0", "3", "5", "7", "9"]);
  // Before the first trial, the five are this far from the mean of the six, on average.
  same(
    rows.map(([name, before]) => `${name}: ${before}`),
    ["a.1: 0.68", "a.2: 1.47"],
  );
  if (!rows.every((row) => +row.at(-1) < 0.1)) throw new Error(rows.join("; "));
  const estimated = [...right.querySelectorAll("figure:has(svg)")]; // without `noise`, a constant
  same(estimated.length, 2);
  for (const figure of estimated) {
    const points = [...figure.querySelectorAll("circle")];
    same(points.length, 5);
    for (const point of points) {
      const [x, y] = ["cx", "cy"].map((name) => parseFloat(point.getAttribute(name)));
      if (!(Math.abs(x + y - 100) < 10)) throw new Error("not on the diagonal");
    }
  }

  const ambiguous = await study("a[1] + abs(a[2]) * x", /^6 participants/m);
  says(ambiguous.innerText, /^Not always\. In [1-6] of 6 sessions the chains disagree/m);
  const [, stuck] = /In (\d) of 6/.exec(ambiguous.innerText);
  same(ambiguous.querySelectorAll(".stuck").length, 2 * stuck);

  await study("a[1] + b * x", /cannot continue\.\n[^]*"b" not in scope/);
  const nobody = { "a.1": [6, 7, 8], "a.2": [6, 7, 8] };
  await study("a[1] + a[2] * x", /cannot continue\.\n[^]*needs a value within/, nobody);
}

/** demos/simulated_study.js: what the page says about three sessions. */
export async function report_of_simulated_study() {
  const { report } = await import(`${origin}/demos/simulated_study.js`);
  const session = (a, b, ...chosen) => {
    const truth = { b, a, c: 10 ** -b };
    const estimate = (off) => ({
      b: { mean: truth.b - off },
      a: { mean: truth.a * off },
      c: { mean: truth.c * off },
    });
    const trials = chosen.map((x) => ({ design: { x, flag: x > 9, side: "left", fixed: 5 } }));
    return { truth, trials, estimates: [1, 1.5, 1.25, 1, 1].map(estimate) };
  };
  const study = {
    config: {
      designs: { x: [1, 10, 100, 1000.25], flag: [false, true], side: ["left", "right"], fixed: 5 },
      stop: { trials: 4 },
      sampler: { chains: 2 },
    },
    prior: { b: [-1, 0, 1], a: [1, 2, 3], c: [10, 100, 1000] },
    names: ["b", "a", "c"],
    participants: 3,
    sessions: [
      session(3, -2, 100, 100, 100, 10),
      session(1, -1, 1, 1, 1, 1000.25),
      session(2, -3, 10, 10, 10, 10),
    ],
    errors: [],
  };
  const main = document.body.appendChild(document.createElement("main"));
  const show = (changes) => {
    main.innerHTML = report({ ...study, ...changes });
    return main.innerText;
  };
  const change = (config) => show({ config: { ...study.config, ...config } });
  const fields = (figure) =>
    [...figure.querySelectorAll("tr")].map(({ children: [value, ...cells] }) => [
      value.innerText,
      ...cells.map((cell) => +(cell.style.opacity ** 2).toFixed(2)),
    ]);
  const points = (figure) =>
    [...figure.querySelectorAll("circle")].map((circle) =>
      ["cx", "cy"].map((name) => Math.round(parseFloat(circle.getAttribute(name)))),
    );
  const estimates = () =>
    [...main.querySelectorAll("main > table tr")].map((row) => row.innerText.split("\t"));

  // The participants stand in the order of `a`, which says most about which places in the list their values have.
  says(show(), /^3 participants\. Their [^.]*\.$/m);
  const [x, flag, b, a, c, ...others] = main.querySelectorAll("figure");
  same(others.length, 0); // `side` is a text, and `fixed` always the same
  same(fields(x), [
    ["1000.25", 0.25, 0, 0],
    ["100", 0, 0, 0.75],
    ["10", 0, 1, 0.25],
    ["1", 0.75, 0, 0],
  ]);
  says(x.innerText, /^x: 1 to 1000\.25 in 98% [^]* true a from 1 to 3$/);
  // Here, `a` and `b` say equally much, so it is the first of them.
  says(flag.innerText, /true b from -3 to -1$/);
  same(fields(flag), [
    ["1", 1, 1, 0.25],
    ["0", 0, 0, 0.75],
  ]);
  same(estimates(), [
    ["Trials", "0", "1", "2", "3", "4"],
    ["b", "1", "1.5", "1.25", "1", "1"],
    ["a", "0%", "50%", "25%", "0%", "0%"],
    ["c", "0%", "50%", "25%", "0%", "0%"],
  ]);
  same(points(b).join(" "), "67,67 100,33 33,100");
  same(points(a).join(" "), "100,0 0,100 50,50");
  same(points(c).join(" "), "50,50 0,100 100,0");
  const isLogarithmic = (figure) => figure.innerText.includes("(logarithmic axes)");
  same([a, b, c].map(isLogarithmic), [false, false, true]);

  // Neighbors share a row if there are many values.
  const many = [...Array.from({ length: 58 }, (_, i) => i + 1), 59.25, 100, 1000.25];
  change({ designs: { x: many }, stop: { trials: 1 } });
  const rows = fields(main.querySelector("figure"));
  same(rows.length, 21);
  same(rows[0], ["59.25 to 1000.25", 0, 0.75, 0.25]);
  same(rows[1], ["56 to 58", 0, 0, 0]);
  same(rows[17], ["8 to 10", 1, 0.25, 0]);
  same(rows[20], ["1", 0, 0, 0.75]);
  same(estimates()[0], ["Trials", "0", "1"]);

  says(change({ sampler: { chains: 1 } }), /^Nobody can tell/m);
  says(change({ strategy: "random" }), /picked at random/);
  says(change({ stop: { trials: 4, sd: { a: 0.1 } } }), /None of them ended early\./);
  const [one, two, three] = study.sessions;
  one.trials.push({ design: { x: 1 } });
  three.trials.pop();
  says(change({ stop: { trials: 5 } }), /2 of them ended early, the first after 3 trials\./);
  says(show({ participants: 10, start: performance.now() - 3000 }), /^3 of 10 so far, about 10 s/m);
  two.trials[2].error = "x <b> 1";
  three.stuck = true;
  says(show(), /^Not always\. In 1 of 3 sessions the chains disagree/m);
  says(main.innerText, /^1 of 12 fits failed, .* The first one, after {"x":1,.*}: x <b> 1$/m);
  const orange = [...main.querySelectorAll("circle")].map((circle) => circle.matches(".stuck"));
  same(orange, [false, false, true, false, false, true, false, false, true]);
}
