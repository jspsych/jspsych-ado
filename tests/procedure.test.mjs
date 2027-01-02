// createADO() without a page: which designs it shows, what it saves, and what it tells the author. A mistake that would
// quietly spoil a study must be refused, and an unusual but correct program must not be.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createADO, models } from "../src/index.js";
import { summarize } from "../src/information.js";
import { jsPsych } from "./node_worker.mjs";

const warnings = [];
console.warn = (text) => warnings.push(text);

const each = (logit) => `for (n in 1:N) log_lik[n] = bernoulli_logit_lpmf(y[n] | ${logit});`;
const PRIORS = "a ~ std_normal(); b ~ std_normal();";
const TARGET = "target += sum(log_lik);";
const APART = "y ~ bernoulli_logit(a + b * x);";
const program = ({
  y = "array[N] int<lower=0, upper=1> y;",
  data = "",
  parameters = "",
  block = each("a + b * x[n]"),
  priors = PRIORS,
  model = TARGET,
  after = "",
} = {}) => `
  data { int<lower=0> N; vector[N] x; ${y} ${data} }
  parameters { real a; real b; ${parameters} }
  transformed parameters { vector[N] log_lik; ${block} }
  model { ${priors} ${model} }
  generated quantities { ${after} }`;
const RANGE = { min: -9, max: 9 };
const number = (density = "normal_lpdf(y[n] | a + b * x[n], 1)") => ({
  y: "vector[N] y;",
  block: `for (n in 1:N) log_lik[n] = ${density};`,
});

/** A procedure that is ready. In its model x and -x teach the same, and 0 and 0.1 (almost) nothing. */
async function start(options, rows) {
  const model = program({ block: each("b * x[n]") });
  const config = { model, designs: { x: [0, 0.1, 4] }, stop: { trials: 12 }, seed: 1, ...options };
  const ado = createADO(jsPsych(rows), config);
  config.stop.trials = 1; // too late: the procedure has its own copy
  await ado.ready();
  return ado;
}
async function finished(options) {
  const ado = await start({ sampler: { warmup: 150, samples: 150 }, ...options });
  while (!ado.done) await ado.update(ado.trial_count % 2);
  return ado;
}

test("which designs are shown", async () => {
  const shown = async (x, options) =>
    (await finished({ designs: { x }, ...options })).history.map(({ design }) => design.x);
  const kinds = (list) => [...new Set(list)].sort((a, b) => a - b);
  const repeats = (list) => list.filter((x, i) => x === list[i - 1]).length;

  assert.deepEqual(kinds(await shown([0.1, 0, 4])), [4]);
  assert.deepEqual(kinds(await shown([0])), [0]); // although it teaches nothing
  const two = await shown([0, 4, -4]);
  assert.deepEqual(kinds(two), [-4, 4]);
  assert.ok(
    repeats(two) > 1 && repeats(two) < 10,
    `a pattern that a participant can learn: ${two}`,
  );
  assert.equal(repeats(await shown([0, 4, -4, 4.01])), 0);
  assert.deepEqual(await shown([0, 4, 4, 4, -4]), two); // as after rounding: a copy is not another design
  // 3 teaches a little more than half of what 4 does, which is enough if there are few better ones.
  const three = await shown([0, 4, 3, 3.01]);
  assert.deepEqual([kinds(three), repeats(three)], [[3, 3.01, 4], 0]);
  assert.deepEqual(kinds(await shown([3, 4])), [3, 4]);
  assert.deepEqual(kinds(await shown([3, 4, 4.01, 4.02, 4.03])), [4, 4.01, 4.02, 4.03]);
  const random = await shown([0.1, 0, 4], { strategy: "random" });
  assert.deepEqual([kinds(random), repeats(random)], [[0, 0.1, 4], 0]);
  assert.notDeepEqual(await shown([0.1, 0, 4], { strategy: "random", seed: 2 }), random);
});

test("a range of designs is a list of round numbers", () => {
  for (const [min, max, step, ...values] of [
    [1, 10, 3, 1, 4, 7, 10],
    [1, 12, 3, 1, 4, 7, 10],
    [0.1, 0.3, 0.2, 0.1, 0.3],
    [-0.3, 0.3, 0.1, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3],
    [-5, -4, 0.5, -5, -4.5, -4],
    [-0.45, 0.45, 0.15, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45],
    [0, 1e13, 5e12, 0, 5e12, 1e13],
    [1000000.1, 1000000.3, 0.1, 1000000.1, 1000000.2, 1000000.3],
    [1e-12, 3e-12, 1e-12, 1e-12, 2e-12, 3e-12],
    [-Math.PI, Math.PI, Math.PI, -Math.PI, 0, Math.PI], // 3.14159265359 is more, and a model may refuse it
    [1, 11 / 6, 5 / 6, 1, 11 / 6], // 1 + 5 / 6 is more
  ]) {
    const config = { model: "", designs: { x: { min, max, step }, z: 1 }, stop: { trials: 1 } };
    assert.deepEqual(createADO(jsPsych(), config).toJSON().config.designs, { x: values, z: 1 });
  }
});

test("the information of a design that was picked at random is its own", async () => {
  const { history } = await finished({ strategy: "random" });
  for (const { design, information } of history)
    assert.equal(information > 0.005, design.x === 4, `${design.x}: ${information}`);
});

// The mean is a + b * x. If the model learns, x is the sum of this and the last design: every answer moves all predictions.
const LAST = "(n > 1 && answered > 0 ? x[min(n - 1, to_int(answered))] : 0)";
for (const [name, noise, data, sum] of [
  ["however small the noise is", 0.02, "", "x[n] /* int answered; */"], // the steps of RANGE are 0.18 wide
  ["however far an answer moves the predictions", 0.15, "real answered;", `(x[n] + ${LAST})`],
])
  test(`the information of a number is right, ${name}`, async () => {
    const model = program({ ...number(`normal_lpdf(y[n] | a + b * ${sum}, ${noise})`), data });
    const designs = { x: [-2, -1, 0, 1, 2] };
    const ado = await start({ model, designs, responses: RANGE, stop: { trials: 14 } });
    assert.match(warnings.splice(0).join(), /`steps` that are not much larger than the noise|^$/);
    const seen = [];
    while (!ado.done) {
      const x = ado.design.x + ((data && ado.history.at(-1)?.design.x) || 0);
      // The eighth response is a surprise: the predictions jump to where the steps are not narrow.
      await ado.update(x + (seen.length === 7 ? 3 : 0));

      const total = (f) => seen.reduce((sum, x) => sum + f(x), noise ** 2); // the prior is standard normal
      const n = total(() => 1);
      const squares = total((x) => x * x);
      const linear = total((x) => x) - noise ** 2;
      const exact =
        Math.log(1 + (squares - 2 * linear * x + n * x * x) / (n * squares - linear ** 2)) / 2;
      const { trial, information } = ado.history.at(-1);
      const limit = [1, 2, 3, 10].includes(trial) ? 0.5 : 0.05; // the steps are still wide, or wide again
      assert.ok(
        Math.abs(information - exact) < limit,
        `trial ${trial}: ${information}, not ${exact}`,
      );
      seen.push(x);
    }
  });

test("stopping at the first trial, from min_trials on, after which every sd is small enough", async () => {
  for (const [sd, min_trials] of [
    [{ a: 99, b: 0.2 }, 3],
    [{ a: 99, b: 99 }, 4],
  ]) {
    const { stop_reason, history } = await finished({ stop: { trials: 99, sd, min_trials } });
    const precise = ({ estimate }) =>
      Object.keys(sd).every((name) => estimate[name].sd <= sd[name]);
    const first = history.find((trial) => trial.trial >= min_trials && precise(trial));
    assert.deepEqual([stop_reason, first.trial], ["sd", history.length]);
  }
});

test("what is saved with a trial", async () => {
  const rows = [{ trial_index: 0 }];
  const model = program({
    parameters: "vector[1] c;",
    priors: PRIORS + "c ~ std_normal();",
    after: "real d = a + b; vector[2] e = [a, b]';",
  });
  const designs = [{ x: 1, image: "a.png" }, { x: 2, image: "b.png" }]; // prettier-ignore
  const ado = await start({ model, designs, label: "main" }, rows);
  assert.equal(ado.estimate(), null);
  rows.push({ trial_index: 1, rt: 500 });
  assert.deepEqual(await ado.update(true), ado.design);

  const [{ design, information, estimate }] = ado.history;
  const expected = {
    trial_index: 1,
    rt: 500,
    ...design,
    ado_label: ado.label,
    ado_trial: 1,
    ado_response: 1,
    ado_information: information,
    ado_rhat: Math.max(...Object.values(estimate).map(({ rhat }) => rhat)),
  };
  for (const name of ["a", "b", "c.1", "d"]) {
    expected[`post_mean_${name}`] = estimate[name].mean;
    expected[`post_sd_${name}`] = estimate[name].sd;
  }
  assert.deepEqual(rows, [{ trial_index: 0 }, expected]);

  await (await start({}, rows)).update(1); // after that trial
  assert.deepEqual(rows[1], expected, "saved with an earlier trial");
});

test("draws() are those behind estimate()", async () => {
  // The answer 0 is impossible, so the fit after it fails.
  const block = "for (n in 1:N) log_lik[n] = y[n] ? log_inv_logit(a) : negative_infinity();";
  const model = program({ block, after: "real c = a + b;" });
  const ado = createADO(jsPsych(), { model, designs: { x: 1 }, stop: { trials: 3 }, seed: 1 });
  assert.equal(ado.draws(), null);
  await ado.ready();
  assert.equal(ado.draws().a.length, 1000); // from the priors
  await ado.update(1);
  ado.draws().a.fill(0); // a copy
  const draws = ado.draws();
  for (const [name, x] of Object.entries(draws))
    assert.deepEqual(summarize([x.subarray(0, 500), x.subarray(500)]), ado.estimate()[name]);
  const same = (c, i) => Math.abs(c - draws.a[i] - draws.b[i]) < 1e-9;
  assert.ok(draws.c.every(same), "another draw at the same position");
  await ado.update(0);
  assert.deepEqual(ado.draws(), draws);
  warnings.length = 0;
});

test("every chain counts, but the first fit is the same for everybody", async () => {
  const run = (options) => finished({ designs: { x: 4 }, stop: { trials: 2 }, ...options });
  const [{ history }, ...others] = await Promise.all([
    run(),
    run({ sampler: { chains: 1, warmup: 150, samples: 150 } }),
    run({ seed: 2 }),
  ]);
  for (const other of others) {
    assert.equal(other.history[0].information, history[0].information);
    assert.notEqual(other.history[1].information, history[1].information);
    assert.notEqual(other.history[1].estimate.b.mean, history[1].estimate.b.mean);
  }
});

test("what counts as a response", async () => {
  const [list, range] = [{}, { model: program(number()), responses: RANGE }];
  for (const [options, rt, given, counts] of [
    [list, 500, true, 1],
    [list, 500, -0, -0], // Math.round(-0.3)
    [list, 500, null, null],
    [list, 500, "Later", /needs one of 0, 1, or null .* got "Later"/],
    [list, 500, undefined, /got undefined/], // a typo in data.response
    [range, 500, 1.5, 1.5],
    [range, 500, 1500, 1500], // in milliseconds, for a model in seconds
    [range, 500, "12", /needs a number, or null .* got "12"/],
    // jsPsych records rt: null if nobody responded
    [list, null, undefined, null],
    [list, null, false, 0], // the right answer in a go/no-go task
    [range, null, null / 1000, null],
    [range, null, Math.log(null), null],
  ]) {
    const rows = [];
    const ado = await start({ ...options, stop: { trials: 1 } }, rows);
    rows.push({ rt });
    await ado.update(given);
    assert.ok(ado.done); // the trial counts, also if nobody responded
    if (counts instanceof RegExp) assert.match(rows[0].ado_error, counts);
    else {
      const { response, error } = ado.history[0];
      assert.deepEqual({ response, error }, { response: counts, error: undefined });
    }
  }
  assert.deepEqual(
    warnings.splice(0).map((text) => text.match(/^jspsych-ado: .* (got .*?);/)[1]),
    [
      "got 1500, outside `responses`. It counts as an answer",
      "got false. It counts as an answer",
      "got 0. It is ignored",
    ],
  );
});

test("answers that the model hardly expected still count", async () => {
  // Always the same number: in the end, the density is much narrower than one of the `steps`.
  const same = { model: program(number("normal_lpdf(y[n] | a, exp(b))")), responses: RANGE };
  // Always 1: this makes b > 1.5 likely, for which the model fails at a design that is never shown. The console says so.
  const always = { model: program({ block: each("x[n] == 0 && b > 1.5 ? log(-b) : b * x[n]") }) };
  // No chain can begin at one of its candidates: they are impossible, or the density has no gradient there.
  const surprise = (logit) => ({
    model: program({
      priors: "a ~ normal(5, 0.1); b ~ std_normal();",
      block: each(`a > -1 ? ${logit} : b * x[n]`),
    }),
  });
  for (const [options, response, warning] of [
    [same, 0.09, /^$/],
    [surprise("negative_infinity()"), 1, /^$/],
    [surprise("lmultiply(0 * a, 0 * a)"), 1, /^$/],
    [always, 1, /log_lik is not a number for some .* Stan says: .* parameter is -?nan/], // -nan on Intel and AMD
  ]) {
    const ado = await start(options);
    warnings.length = 0; // from before the first trial
    while (!ado.done) await ado.update(response);
    assert.deepEqual(new Set(ado.history.map((trial) => trial.error)), new Set([undefined]));
    assert.match(warnings.splice(0).join(), warning);
  }
});

/** What a session finds out about a parameter: the chains must agree, so all of them began at a good value. */
async function found(name, options, respond) {
  const ado = await start(options);
  while (!ado.done) await ado.update(respond(ado.design));
  const { mean, rhat } = ado.estimate()[name];
  assert.ok(rhat < 1.1, `${name} = ${mean}, R-hat ${rhat}`);
  return mean;
}

// Stan's own starts for `k` are around 1. From there, one of the two chains never found a value of about 0.04.
test("a parameter that is far from 1", async () => {
  const demo = new URL("../demos/random_dot_motion/index.html", import.meta.url);
  const [, model] = readFileSync(demo, "utf8").match(/const model = `([^`]+)`/);
  const options = {
    model: model.replace("log(8)", "log(0.04)"), // the coherence is in percent here
    designs: { coherence: 100 },
    responses: { min: -5, max: 5, steps: 250 },
    stop: { trials: 2 },
    seed: 37,
  };
  const seconds = [0.57, 0.46];
  const k = await found("k", options, () => seconds.shift());
  assert.ok(k < 0.2, `k = ${k}`);
});

// Several values of `a` nearly explain the answers: only the most probable of a chain's starts leads to the right one.
test("a likelihood with many peaks", async () => {
  const options = {
    model: program({
      ...number("normal_lpdf(y[n] | sin(4 * a * x[n]), 0.3)"),
      priors: "a ~ std_normal(); b ~ normal(100, 1);", // so that the order of the parameters counts
    }),
    designs: { x: [0.6, 1.4] },
    responses: RANGE,
    stop: { trials: 6 },
    seed: 3,
  };
  const a = await found("a", options, ({ x }) => Math.sin(4 * -0.8 * x));
  assert.ok(Math.abs(a + 0.8) < 0.1, `a = ${a}`);
});

// Nearly all values that this prior allows are far away, where the answers do not say in which direction to go.
test("a prior that is nearly flat", async () => {
  const options = {
    model: program({
      ...number("normal_lpdf(y[n] | inv_logit(4 * (x[n] - a)), 0.1)"),
      priors: "a ~ normal(0, 1000); b ~ std_normal();",
    }),
    designs: { x: [-3, -2, -1, 0, 1, 2, 3] },
    responses: RANGE,
  };
  // Without a start near 0, one chain gets lost with the first seed, and the other one with the second.
  for (const seed of [9, 21]) {
    const a = await found("a", { ...options, stop: { trials: 4 }, seed }, ({ x }) => x > 0.5);
    assert.ok(Math.abs(a) < 3, `a = ${a}`);
  }
});

test("two of each answer, so that a third one is impossible, and none is left at the end", async () => {
  const block = `{
    vector[2] left = [2, 2]';
    for (n in 1:N) {
      real other = left[2] * exp(a + b * x[n]);
      log_lik[n] = bernoulli_lpmf(y[n] | other / (left[1] + other));
      if (n <= answered) left[y[n] + 1] -= 1;
    }
  }`;
  const model = program({ data: "int answered;", block });
  const ado = await start({ model, stop: { trials: 4 } });
  for (const response of [1, 0, 1, 0]) await ado.update(response);
  assert.deepEqual([ado.stop_reason, warnings], ["trials", []]);
});

test("update() too early, twice, and too late", async () => {
  const config = { model: program(), designs: { x: 1 }, stop: { trials: 1 } };
  const forgotten = createADO(jsPsych(), config);
  await assert.rejects(createADO(jsPsych(), config).update(1), /Put ado\.preload\(\)/);
  const ado = await start(config);
  const first = ado.update(1);
  await assert.rejects(ado.update(1), /has not finished/);
  await first;
  await assert.rejects(ado.update(1), /after the procedure was done/);
  // Repeating a run after an experiment.
  const repeated = await start({}, [{ rt: 500 }]);
  await assert.rejects(repeated.update("Later"), /needs one of 0, 1/);
  // Repeating it in the first trial of an experiment, before there are any data: an error alone would leave a blank page.
  let end;
  const page = {
    ...jsPsych(),
    getStartTime: () => true,
    abortExperiment: (...args) => (end = args),
  };
  const resumed = createADO(page, config);
  await resumed.ready();
  await assert.rejects(resumed.update("Later"), /needs one of 0, 1/);
  assert.match(end[0], /needs one of 0, 1/);
  assert.match(end[1].ado_error, /needs one of 0, 1/);
  // `forgotten` was first, so its model is ready by now, and it must fail nevertheless.
  assert.throws(() => forgotten.design, /Put ado\.preload\(\)/);
  await assert.rejects(forgotten.update(1), /Put ado\.preload\(\)/);
});

test("saved.config and the same responses repeat a run", async () => {
  const seeds = new Set();
  for (const strategy of ["ado", "random"]) {
    const first = await start({ seed: undefined, strategy });
    for (const response of [1, 0, null, 1, 1, 0]) await first.update(response);
    const saved = JSON.parse(JSON.stringify(first));
    const again = await start(saved.config);
    for (const { response } of saved.history) await again.update(response);
    assert.deepEqual(again.toJSON(), first.toJSON());
    assert.notEqual(first.toJSON().config.stop, first.toJSON().config.stop, "not a copy");

    const [, before, missed] = saved.history;
    assert.deepEqual(missed.estimate, before.estimate, "no response, but it taught something");
    seeds.add(saved.config.seed);
  }
  assert.equal(seeds.size, 2, "participants get the same designs");
});

// If this fails, a saved run needs the version that saved it, and the changelog must say so.
test("a run that was saved with 0.5.0 gets the same questions", async () => {
  // A draw with a y_rep below -4 does not count, so Stan's own random numbers matter, too.
  const after = "array[N] real<lower=-4> y_rep; for (n in 1:N) y_rep[n] = normal_rng(0, 1);";
  const designs = { x: { min: -4, max: 4, step: 0.5 } };
  const { history } = await finished({ model: program({ after }), designs, seed: 3 });
  assert.deepEqual(
    history.map(({ design }) => design.x),
    [3.5, -3, 3, -1.5, 2, 0.5, 1.5, 0, -1.5, -2, -1.5, -4],
  );
});

test("another browser repeats a run, although its exp() and log() differ in the last digit", async (t) => {
  const model = program({ block: each("exp(b) * x[n]") }); // x and -x teach the same
  const run = async () =>
    (await finished({ model, designs: { x: [-4, -2, -1, 1, 2, 4] } })).history;
  const first = await run();
  for (const name of ["exp", "log"]) {
    const right = Math[name];
    t.mock.method(Math, name, (x) => right(x) * (1 + 2e-16 * Math.sin(1e6 * x)));
  }
  const again = await run();
  assert.notDeepEqual(again, first, "neither was used");
  assert.deepEqual(
    again.map(({ design }) => design.x),
    first.map(({ design }) => design.x),
  );
});

test("the browser asks whether an author has changed their model file", async (t) => {
  const { mock } = t.mock.method(globalThis, "fetch", async () => new Response(program()));
  for (const model of ["my_model.stan", models.hyperbolic]) await start({ model });
  const asked = mock.calls.map(({ arguments: [address, { cache }] }) => [address, cache]);
  assert.deepEqual(asked, [
    ["my_model.stan", "no-cache"], // as it is, so relative to the page
    [models.hyperbolic, "default"],
  ]);
});

test("a simulated participant learns from the trials so far", async () => {
  // Answers 1 after an odd number of trials. Stan allows `jacobian +=` only in this block.
  const logit = "20 * (min(n - 1, answered) % 2) - 10 + for_each_trial[min(n, answered + 1)]";
  const block = `jacobian += 0; if (N < 0) print("model {"); ${each(logit)}`;
  const model = program({ data: "int answered; array[4] int for_each_trial;", block });
  const data = { for_each_trial: [0, 0, 0, 0] };
  const ado = await start({ model, data, stop: { trials: 4 } });
  const answer = ado.simulate({ a: 0, b: 0 });
  await ado.ready(true); // as preload() calls it in a simulated run
  while (!ado.done) await ado.update(answer().data.response);
  assert.deepEqual(ado.history.map((trial) => trial.response), [0, 1, 0, 1]); // prettier-ignore
});

test("a simulated number has the model's noise, although the `steps` are wider", async () => {
  const model = program(number("normal_lpdf(y[n] | a + b * x[n], 0.05)"));
  const ado = await start({ model, responses: RANGE });
  const answer = ado.simulate({ a: 0, b: 0 }, (y) => ({ rt: Math.round(1000 * y) }));
  const seconds = () => answer().data.rt / 1000;
  await ado.ready(true);
  const { sd } = summarize([Float64Array.from({ length: 4000 }, seconds)]);
  assert.ok(Math.abs(sd - 0.05) < 0.003, `${sd}`);
  assert.match(warnings.pop(), /`steps` that are not much larger than the noise/);
  await ado.update(seconds()); // not exactly what was drawn, because it is rounded
});

test("mistakes in the use of simulate()", async () => {
  const ado = await start();
  await ado.ready(true);
  const answer = ado.simulate({ a: 0, b: 0 });
  assert.throws(answer, /once, when you write the trial, and not inside/);
  await ado.ready(true);
  // The buttons the wrong way round would make the study look worse than it is.
  await assert.rejects(ado.update(1 - answer().data.response), /response was y = \d, but/);
  ado.simulate({ a: 0 });
  await assert.rejects(ado.ready(true), /ado\.simulate\(\) needs a value .* missing data for b/);
  // Without a usable probability, the last of the responses would always be the answer.
  for (const [a, sd, message] of [
    [999, 1, /none of the `responses` to {"x":\d+} has a probability/],
    [0, 0, /Scale parameter is 0, but must be positive/],
  ]) {
    const numbers = { ...number("normal_lpdf(y[n] | a + b * x[n], sd)"), parameters: "real<lower=0> sd;", priors: `${PRIORS} sd ~ std_normal();` }; // prettier-ignore
    const never = await start({ model: program(numbers), responses: RANGE });
    never.simulate({ a, b: 0, sd });
    await assert.rejects(never.ready(true), message);
  }
});

/** What preload() or the console tells the author about a model, or null. */
async function verdict(parts, options) {
  const config = { model: program(parts), designs: { x: [-2, -1, 0, 1, 2] }, ...options };
  try {
    await start(config);
    return warnings.pop() ?? null;
  } catch (error) {
    return error.message;
  }
}
const accepted = (what, parts, options) =>
  test(`accepted: ${what}`, async () => assert.equal(await verdict(parts, options), null));
const refused = (what, message, parts, options) =>
  test(`refused: ${what}`, async () =>
    assert.match(String(await verdict(parts, options)), message));

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const [, example] = readme.match(/```stan\n([^]*?)```/);
accepted("the README's program", {}, { model: example, designs: { delay: [1, 30], amount: 20 } });
accepted(
  "a number as the response, without the constant that ~ leaves out",
  { ...number(), model: "y ~ normal(a + b * x, 1);" },
  { responses: RANGE },
);
accepted("learning from the answered trials", {
  data: "int answered;",
  block: `{
    real q = 0;
    for (n in 1:N) {
      log_lik[n] = bernoulli_logit_lpmf(y[n] | a + b * q);
      if (n <= answered) q += 0.3 * (x[n] - q);
    }
  }`,
  model: `{
    real q = 0;
    for (n in 1:N) { y[n] ~ bernoulli_logit(a + b * q); q += 0.3 * (x[n] - q); }
  }`,
});
accepted(
  "a response time that depends on the last one, and more of them are impossible in every trial",
  {
    y: "vector[N] y;",
    data: "int answered;",
    parameters: "real<lower=0> t0; real<lower=0> fatigue;",
    block: `{
      real error = 0;
      for (n in 1:N) {
        real t = y[n] - t0 - fatigue * min(n - 1, answered);
        log_lik[n] = t > 0 ? lognormal_lpdf(t | a + b * error, 1) : negative_infinity();
        if (n <= answered) error = log(t) - a;
      }
    }`,
    priors: PRIORS + "t0 ~ normal(0.3, 0.1); fatigue ~ normal(0.1, 0.01);",
  },
  { responses: { min: 0, max: 40 }, designs: { x: Array.from({ length: 40 }, (_, i) => i) } },
);
accepted(
  "an effect of the last answer that makes the noise negative for most parameter values",
  {
    y: "vector[N] y;",
    data: "int answered;",
    block: `for (n in 1:N) {
      int last = min(n - 1, answered);
      real m = last ? x[n] - exp(b) * (y[last] - x[n]) : x[n];
      log_lik[n] = normal_lpdf(y[n] | m, 0.2 * m);
    }`,
  },
  { responses: { min: 0, max: 9 }, designs: { x: [1, 4] } },
);
accepted(
  "one or two options, and an index of 0 after an answer that was not possible",
  {
    data: "int answered; array[N] int other;",
    block: `{
      vector[2] value = [a, b]';
      for (n in 1:N) {
        if (other[n]) log_lik[n] = bernoulli_logit_lpmf(y[n] | value[other[n]] - value[1]);
        else log_lik[n] = y[n] ? negative_infinity() : 0;
        if (n <= answered) value[y[n] ? other[n] : 1] += 0.3 * x[n];
      }
    }`,
  },
  { designs: { x: 1, other: [2, 0] } },
);
const STEPS = {
  data: "int answered; int T;",
  parameters: "vector[T] step;",
  block: each("a + b * x[n] + sum(step[1:min(n, answered + 1)])"),
  priors: PRIORS + "step ~ std_normal();",
};
const TWO_TRIALS = { data: { T: 2 }, stop: { trials: 2 } };
accepted("a parameter for each trial of the session, and more designs than trials", STEPS, TWO_TRIALS); // prettier-ignore
accepted("a probability that is kept above 1e-10, and a prior under which many are lower", {
  block: `for (n in 1:N) {
    real p = inv_logit(a + b * x[n]);
    log_lik[n] = log(fmax(y[n] == 1 ? p : 1 - p, 1e-10));
  }`,
  priors: "a ~ std_normal(); b ~ normal(0, 100);",
  model: APART,
});
accepted("a little added to each probability, so that they add up to 1.00002", {
  block:
    "for (n in 1:N) log_lik[n] = log_sum_exp(bernoulli_logit_lpmf(y[n] | a + b * x[n]), log(1e-5));",
});
accepted("no number if a < -2, another one if a > 2, an undefined quantity, and log_lik_total", {
  block:
    "for (n in 1:N) log_lik[n] = 0 * sqrt(a + 2) + bernoulli_logit_lpmf(y[n] | fmin(a, 2) + b * x[n]);",
  model: APART,
  after: "real ratio = sqrt(a) / b; real log_lik_total = sum(log_lik);",
});
accepted(
  "constants, true/false, lists and text",
  {
    data: "real mu; real limit; array[N] int<lower=0, upper=1> flag; array[N] vector[2] pair;",
    block: each("mu + a * flag[n] + b * x[n] * pair[n][2]"),
  },
  {
    data: { mu: 0.5, limit: Infinity },
    designs: [
      { x: 1, flag: true, pair: [0, 1], image: "a.png" },
      { x: 2, flag: false, pair: [1, 1], image: "b.png" },
      { x: 3, flag: -0, pair: [1, 1], image: "c.png" }, // -1 * 0
    ],
  },
);

const DISAGREE = /model block and log_lik disagree/;
refused(
  "target += sum(log_lik) forgotten, although few parameter values allow the likely responses",
  DISAGREE,
  { ...number("normal_lpdf(y[n] | a + b * x[n], 0.01)"), model: "" },
  { responses: RANGE, designs: { x: [0, 1, 2, 3, 4] } },
);
refused("the likelihood counted twice", DISAGREE, { model: TARGET + APART });
refused("target += sum(log_lik) forgotten, and a parameter for each trial", DISAGREE, { ...STEPS, model: "" }, TWO_TRIALS); // prettier-ignore
refused("a probability above 1 for some parameter values, corrected only in log_lik", DISAGREE, {
  block:
    "for (n in 1:N) log_lik[n] = bernoulli_lpmf(y[n] | fmin(fmax(0.5 + 0.2 * b * x[n], 0.01), 0.99));",
  model: "y ~ bernoulli(0.5 + 0.2 * b * x);",
});
refused("errors forgotten, where only 2% of the answers are errors", DISAGREE, {
  priors: "a ~ normal(4, 0.3); b ~ normal(0, 0.1);",
  model: "for (n in 1:N) if (y[n]) target += log_lik[n];",
});
refused(
  "a bias with the wrong sign on the left, although few parameter values allow the likely responses",
  DISAGREE,
  {
    data: "array[N] int right;",
    block: each("b * x[n] + (right[n] ? a : -a)"),
    priors: "a ~ std_normal(); b ~ normal(0, 100);",
    model: APART,
  },
  { designs: { x: [-3, -2, -1, 1, 2, 3], right: [0, 1] } },
);

const OTHER_ROWS = /log_lik\[n\] must depend only on row n/;
for (const designs of [{ x: [1, 2] }, { z: [0, 1], x: [1, 2, 3] }, { z: [0, 1, 2], x: [3, 2, 1] }])
  for (const [what, logit] of [
    ["a predictor standardized on the whole data set", "a + b * (x[n] - mean(x)) / sd(x)"],
    ["a predictor divided by its largest size", "a + b * x[n] / max(abs(x))"],
    ["a predictor relative to the first row", "a + b * (x[n] - x[1])"],
    ["the previous response", "a + b * x[n] + (n > 1 ? y[n - 1] : 0)"],
    ["the design itself", "a + b * x[n] + (n > 1 && answered > 0 ? x[min(n, answered)] : 0)"],
    ["a small effect of the response before the last, but not for the next trial", "a + b * x[n] + (n > 2 && n <= answered ? 0.1 * y[n - 2] : 0)"], // prettier-ignore
    ["the previous response, but only for one possible next trial", "a + b * x[n] + (n > 1 && n <= answered + 1 ? y[n - 1] : 0)"], // prettier-ignore
    ["the previous response at one design, but not for the next trial", "a + b * x[n] + (x[n] == 2 && n > 1 && n <= answered ? y[n - 1] : 0)"], // prettier-ignore
    ["the previous response in the second trial, but not for the next one", "a + b * x[n] + (n == 2 && n <= answered ? y[n - 1] : 0)"], // prettier-ignore
  ]) {
    const parts = { data: "int answered;", block: each(logit) };
    refused(`${what}, ${JSON.stringify(designs)}`, OTHER_ROWS, parts, { designs });
  }
refused(
  "a change of design",
  OTHER_ROWS,
  number("normal_lpdf(y[n] | a + b * (n > 1 && x[n] != x[n - 1]), 1)"),
  { responses: RANGE },
);
for (const [what, logit] of [
  ["the previous response, but not for the next trial", "a + b * x[n] + (n > 1 && n <= answered ? y[n - 1] : 0)"], // prettier-ignore
  ["for the next trial the response before the last, not the last", "a + b * x[n] + (min(n - 2, answered) > 0 ? y[min(n - 2, answered)] : 0)"], // prettier-ignore
  ["the likely response after a change of design, but not for the next trial", "a + b * x[n] - 9 * (n > 2 && n <= answered && y[n] == 1 && x[n - 1] != x[n - 2])"], // prettier-ignore
])
  refused(`${what}, if one answer is rare`, OTHER_ROWS, {
    data: "int answered;",
    block: each(logit),
    priors: "a ~ normal(9, 0.3); b ~ std_normal();",
  });
for (const [what, density] of [
  ["the design itself, if every parameter value finds only few of the responses plausible", "normal_lpdf(y[n] | a + b * x[n] + (answered > 0 ? x[min(n, answered)] : 0), 0.02)"], // prettier-ignore
  ["a response far from the one before, but not for the next trial", "normal_lpdf(y[n] | a + b * x[n] + (n > 2 && n <= answered && abs(y[n - 1] - y[n - 2]) > 1), 1)"], // prettier-ignore
])
  refused(what, OTHER_ROWS, { ...number(density), data: "int answered;" }, { responses: RANGE });
for (const [what, effect] of [
  ["the same response to the same design", "x[last] == x[last - 1] && y[last] == y[last - 1]"],
  ["the same response to another design", "x[last] != x[last - 1] && y[last] == y[last - 1]"],
  ["another response to the same design", "x[last] == x[last - 1] && y[last] != y[last - 1]"],
  ["a response that comes back", "last > 2 && y[last] != y[last - 1] && y[last] == y[last - 2]"],
])
  refused(
    `${what}, one of four, but only for one possible next trial`,
    OTHER_ROWS,
    {
      y: "array[N] int y;",
      data: "int answered;",
      block: `for (n in 1:N) {
        int last = min(n - 1, answered);
        vector[4] value = [a, b * x[n], 2 * b * x[n], 3 * b * x[n]]';
        if (n <= answered + 1 && last > 1 && ${effect}) value[y[last] + 1] -= 2;
        log_lik[n] = categorical_logit_lpmf(y[n] + 1 | value);
      }`,
    },
    { responses: [0, 1, 2, 3], designs: { x: [0, 1] } },
  );
refused("a state for a next row that is not there", /^log_lik .* N is 4 .* index 5 out of range/, {
  data: "int answered;",
  block: `{
    vector[N] state = rep_vector(0, N);
    for (n in 1:N) {
      log_lik[n] = bernoulli_logit_lpmf(y[n] | a + b * x[n] + state[min(n, answered + 1)]);
      if (n <= answered) state[n + 1] = state[n] + 0.3 * (y[n] - 0.5);
    }
  }`,
});
refused(
  "a predictor scaled to the range of the data, which is 0 / 0 in the first trial",
  /^log_lik .* N is 1 and the answered trials are \[\]\. .* is -?nan/,
  { block: each("a + b * (x[n] - min(x)) / (max(x) - min(x))") },
  { designs: { x: [1, 2] } },
);
refused("the mean of an option that was never chosen", /^log_lik .* N is 2 .* or a 0 \/ 0/, {
  data: "int answered;",
  block: `{
    real total = 0;
    real times = 0;
    for (n in 1:N) {
      real p = inv_logit(a + (min(n - 1, answered) ? b * total / times : 0));
      log_lik[n] = log(y[n] ? p : 1 - p);
      if (n <= answered) { times += y[n]; total += y[n] * x[n]; }
    }
  }`,
});
refused("learning that ends when the design changes, also among possible trials", OTHER_ROWS, {
  data: "int answered;",
  block: `{
    real learned = 0;
    for (n in 1:N) {
      if (n > 1 && x[n] != x[n - 1]) learned = 0;
      log_lik[n] = bernoulli_logit_lpmf(y[n] | a + learned);
      if (n <= answered) learned += b;
    }
  }`,
});

refused("a lapse rate for only one of the two responses", /add up to more than 1/, {
  block: `for (n in 1:N) {
    real p = inv_logit(a + b * x[n]);
    log_lik[n] = log(y[n] == 1 ? 0.1 + 0.9 * p : 1 - p);
  }`,
});

refused(
  "a density for a list of responses",
  /add up to more than 1.* needs a range/,
  number("normal_lpdf(y[n] | a + b * x[n], 0.3)"),
  { responses: [-1, -0.5, 0, 0.5, 1] },
);
for (const [what, density] of [
  ["`steps` that are much larger than the noise", "normal_lpdf(y[n] | x[n] + 0.09 + 0.001 * (a + b), 0.01)"], // prettier-ignore
  ["a density that ignores the sign, and so counts for two responses", "normal_lpdf(abs(y[n]) | 4 + a, exp(0.1 * b))"], // prettier-ignore
])
  refused(what, /add up to more than 1.* use more `steps`/, number(density), { responses: RANGE });

refused(
  "a probability above 1 for many parameter values",
  /not a number for \d\d% of the parameter values\. Stan says: .*Probability parameter is .*, but must be/,
  { block: "for (n in 1:N) log_lik[n] = bernoulli_lpmf(y[n] | 0.5 + b * x[n]);" },
);
refused("no number if a < -1.5", /^jspsych-ado: log_lik is not a number for some .* Stan says/, {
  block: each("a + b * x[n] + 0 * sqrt(a + 1.5)"),
});
refused(
  "0 * log(0) at one design",
  /not a number for 100% of the parameter values at the design {"x":2}\. .*negative_infinity/,
  { block: "for (n in 1:N) log_lik[n] = (y[n] - 1) * log(2 - x[n]) + a * 0;" },
  { designs: { x: [1, 2] }, responses: [1, 0] },
);
refused(
  "a design that the program does not allow",
  /must be greater than or equal to 0/,
  { data: "vector<lower=0>[N] t;" },
  { designs: { x: 1, t: [-1, 1] } },
);
refused("no log_lik", /must report log_lik/, {}, { model: program().replaceAll("log_lik", "ll") });
refused("a parameter without a prior", /b has no finite prior/, { priors: "a ~ std_normal();" });
refused("a derived number that exceeds its limit", /a has no .* number in `generated quantities`/, {
  after: "real<upper=2> c = a;",
});
refused("a parameter for every trial", /number of parameters must not depend/, {
  parameters: "vector[N] z;",
  priors: PRIORS + "z ~ std_normal();",
});
refused(
  "a range that is too narrow",
  /expects \d\d% of the responses to {"x":5} to be outside `responses`/,
  number(),
  { responses: { min: 0, max: 1 }, designs: { x: [0, 5] } },
);
refused(
  "a lapse rate that is forgotten for one response",
  /expects [23]% of the responses .* is log_lik the full log probability/,
  {
    block: `for (n in 1:N) {
      real p = inv_logit(a + b * x[n]);
      log_lik[n] = log(y[n] == 1 ? 0.025 + 0.95 * p : 0.95 * (1 - p));
    }`,
  },
);
refused(
  "3 / 10 is 0 in Stan",
  /Found integer division/,
  { data: "array[N] int percent;", block: each("a + b * (percent[n] / 100)") },
  { designs: { x: 1, percent: [10, 20, 40] } },
);

test("refused: mistakes in the options", async () => {
  const HUGE = { min: 0, max: 5000, step: 1 };
  assert.throws(() => createADO({ model: "" }), /must be what initJsPsych\(\) returned/);
  assert.throws(() => createADO(jsPsych()), /the second argument must be \{ model: /);
  assert.throws(
    () => createADO({ version: () => "8.3.0" }, {}),
    /needs jsPsych 8\.4 .* has 8\.3\.0/,
  );
  for (const [options, message] of [
    [{ n_trials: 40 }, /no option n_trials/],
    [{ sampler: { num_warmup: 50 } }, /no option sampler\.num_warmup/],
    [{ sampler: 500 }, /`sampler` must be \{ chains: /],
    [{ stop: { trials: 9, sds: { b: 0.1 } } }, /no option stop\.sds/],
    [{ responses: { ...RANGE, step: 50 } }, /no option responses\.step/],
    [{ model: undefined }, /`model` must be/],
    [{ strategy: "Random" }, /"ado" or "random"; got "Random"/],
    [{ seed: Date.now() }, /`seed` must be a whole number/],
    [{ seed: "12" }, /`seed` must be a whole number/],
    [{ sampler: { samples: 3 } }, /takes whole numbers: at least 4 samples/],
    [{ sampler: { warmup: 100 } }, /a warmup of at least 150/],
    [{ stop: undefined }, /stop: \{ trials: 40 \}/],
    [{ stop: { trials: 9, sd: 0.1, min_trials: 2 } }, /must name parameters/],
    [{ stop: { trials: 9, sd: { b: 0 }, min_trials: 2 } }, /each with a limit above 0/],
    [{ stop: { trials: 9, min_trials: 2 } }, /must name parameters/],
    [{ stop: { trials: 9, sd: { b: 0.1 } } }, /also needs `stop\.min_trials`/],
    [{ stop: { trials: 9, sd: { b: 0.1 }, min_trials: 9 } }, /below `stop\.trials`/],
    [{ stop: { trials: 9, sd: { B: 0.1 }, min_trials: 2 } }, /the model has no B; it has a, b/],
    [{ responses: [1] }, /`responses` must be/],
    [{ responses: { min: 9, max: -9 } }, /smaller than its max/],
    [{ responses: { min: 0, max: Infinity } }, /needs finite numbers/],
    [{ responses: { ...RANGE, steps: 0 } }, /a whole number of `steps`/],
    [{ designs: {} }, /`designs` must be/],
    [{ designs: [{ x: 5 }, { X: 5 }] }, /no number for x, but undefined, in .* \{"X":5\}/],
    [{ designs: { x: [Math.log(0), 1] } }, /no number for x, but -Infinity/],
    [{ designs: { x: [1, 2], y: [0, 1] } }, /the library sets y; remove yours/],
    [{ designs: { x: { from: 1, to: 9, by: 2 } } }, /no option designs\.x\.from; use min/],
    [{ designs: { x: { min: 1, max: 9 } } }, /`designs\.x` needs .* a step that gives 2 to 100000/],
    [{ designs: { x: { min: 9, max: 1, step: -2 } } }, /a larger max/],
    [{ designs: { x: { min: 1, max: 9, step: 20 } } }, /a step that gives 2/],
    [{ designs: { x: { min: 0, max: 1e6, step: 1 } } }, /to 100000 values/],
    [{ designs: { x: { min: "1", max: "9", step: "2" } } }, /needs finite numbers/],
    [{ designs: { x: HUGE, z: HUGE } }, /cannot compare 25010001 designs with 2 /],
    [{ designs: { x: HUGE }, responses: { ...RANGE, steps: 200 } }, /5001 designs with 200 /],
    [{ designs: [{ x: 1 }, { x: 2 }], sampler: { samples: 1e8 } }, /2 designs with 2 /],
    [{ data: { x: 3 } }, /x is in `data` and in `designs`/],
    [{ data: { y: [0, 1] } }, /the library sets y; remove yours/],
  ])
    assert.match(String(await verdict({}, options)), message);
});

// Its starts are then too long. They would break the engine for all later tests, so this one is the last.
test("a program that has fewer parameters after some answers", async () => {
  const model = program({
    data: "int answered;",
    parameters: "vector[answered > 5 ? 0 : 5] z;",
    priors: `${PRIORS} z ~ std_normal();`,
  });
  const { history } = await finished({ model });
  assert.ok(history.every((trial) => !trial.error));
});
