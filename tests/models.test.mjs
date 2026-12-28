// The Stan programs in this repository, run by the vendored engine in plain Node, against posteriors and predictions
// recorded from jspsych-ado 0.3.0 (a different sampler build and a separate copy of each likelihood).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./node_worker.mjs";
const { compile, withKnownParameters } = await import("../src/stan.js");

const reference = JSON.parse(readFileSync(new URL("./reference.json", import.meta.url), "utf8"));

/** Data for a program, from rows of { design, response }. */
const pack = (rows, designVariables) => ({
  N: rows.length,
  y: rows.map((row) => row.response),
  ...Object.fromEntries(designVariables.map((name) => [name, rows.map((row) => row.design[name])])),
});
/** Expect these probabilities of the responses when the parameters, too, are data, as for ado.simulate(). */
async function predicts(code, data, probabilities) {
  const run = await compile(withKnownParameters(code));
  const [{ columns }] = await run(data, null, { chains: 1, warmup: 0, samples: 1, seed: 1 });
  probabilities.forEach((expected, i) => {
    const p = Math.exp(columns[`log_lik.${i + 1}`][0]);
    assert.ok(Math.abs(p - expected) < 1e-6, `response ${i + 1}: ${p} is not ${expected}`);
  });
}
/** The 10%, 50% and 90% quantiles with their Monte Carlo errors, from 40 batches of draws. */
function summary(draws) {
  const at = (x) => {
    const s = Float64Array.from(x).sort();
    return [0.1, 0.5, 0.9].map((q) => s[Math.floor(q * s.length)]);
  };
  const size = draws.length / 40;
  const batches = Array.from({ length: 40 }, (_, b) => at(draws.slice(b * size, (b + 1) * size)));
  return at(draws).map((value, i) => {
    const v = batches.map((x) => x[i]),
      c = v.reduce((p, q) => p + q) / 40;
    return [value, Math.sqrt(v.reduce((p, x) => p + (x - c) ** 2, 0) / 39 / 40)];
  });
}

for (const [file, { truth, trials, posterior, predictions }] of Object.entries(reference)) {
  const code = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const variables = Object.keys(trials[0].design);

  test(`${file}: predictions at known parameters`, () => {
    const data = { ...pack(predictions, variables), ...truth };
    return predicts(code, data, predictions.map((row) => row.probability)); // prettier-ignore
  });

  test(`${file}: the prior, and the posterior after 10 and 40 trials`, async () => {
    const run = await compile(code);
    for (const [N, expected] of Object.entries(posterior)) {
      const data = pack(trials.slice(0, N), variables);
      const sampler = { chains: 4, warmup: 1000, samples: 5000, seed: 1 };
      const chains = (await run(data, null, sampler)).map((fit) => fit.columns);
      const [first] = Object.keys(expected);
      assert.equal(new Set(chains.map((c) => c[first][0])).size, 4, "chains repeat each other");
      for (const [parameter, was] of Object.entries(expected))
        summary(chains.flatMap((c) => Array.from(c[parameter]))).forEach(([value, error], i) => {
          const z = Math.abs(value - was[i][0]) / Math.hypot(error, was[i][1]);
          assert.ok(
            z < 5,
            `${parameter} after ${N} trials, quantile ${[10, 50, 90][i]}%: ${value}, was ${was[i][0]} (z = ${z.toFixed(1)})`,
          );
        });
    }
  });
}

test("known parameters in a program with functions, comments, and a message with a brace", () => {
  const code = `
    functions { /* { */ real twice(real x) { return 2 * x; } } // {
    data { int<lower=0> N; vector[N] x; array[N] int<lower=0, upper=1> y; }
    transformed   data { real four = twice(2); }
    parameters { real b; }
    model { if (b > 9) reject("{ // too large"); b ~ std_normal(); y ~ bernoulli_logit(four * b * x); }
    generated quantities {
      vector[N] log_lik;
      for (n in 1:N) log_lik[n] = bernoulli_logit_lpmf(y[n] | four * b * x[n]);
    }`;
  return predicts(code, { N: 1, x: [1], y: [1], b: 0.25 }, [1 / (1 + Math.exp(-1))]);
});
