// The Stan programs in this repository, run by the vendored engine in plain Node, against posteriors and predictions
// recorded from jspsych-ado 0.3.0 (a different sampler build and a separate copy of each likelihood). The posteriors of
// `hyperbolic`, which has another prior since then, are from numerical integration.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarize } from "../src/information.js";
import { compile, withKnownParameters } from "../src/stan.js";
import "./node_worker.mjs";
import reference from "./reference.json" with { type: "json" };

/** Data for a program, from rows of { design, response }. */
const pack = (rows, designVariables) => ({
  N: rows.length,
  answered: rows.length,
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
    const { sd } = summarize([Float64Array.from(batches, (quantiles) => quantiles[i])]);
    return [value, sd / Math.sqrt(40)];
  });
}

// First, because the tests of this file share one engine.
test("a second worker starts only when the first has loaded the engine", async (t) => {
  const { mock } = t.mock.method(Worker.prototype, "postMessage");
  const workers = () => new Set(mock.calls.map((call) => call.this)).size;
  const run = await compile("parameters { real a; } model { a ~ std_normal(); }");
  assert.equal(workers(), 2); // one that compiles, and one that samples
  await run({}, null, { chains: 2, warmup: 0, samples: 1 });
  assert.equal(workers(), 3);
});

test("after a run that failed, the engine is loaded again before the next one", async (t) => {
  const { mock } = t.mock.method(Worker.prototype, "postMessage");
  const run = await compile("data { int n; } parameters { real a; } model { a ~ normal(n, 1); }");
  const endless = run({ n: 0 }, null, { chains: 2, warmup: 0, samples: 1e5, seconds: 0 });
  await assert.rejects(endless, /The fit took more than 0 seconds/);
  assert.ok(mock.calls.every((call) => !call.this.onmessage)); // no worker is still busy with it
  assert.equal(new Set(mock.calls.map((call) => call.this)).size, 5); // the last two are new
  // The reason is not lost if that is not possible.
  t.mock.method(AbortSignal, "timeout", (ms) => (ms > 30000 ? AbortSignal.abort() : undefined));
  await assert.rejects(run({}, null, { chains: 1, warmup: 0, samples: 1 }), /missing data/);
});

// stanli 0.45.0 stopped at some of these sizes: "memory access out of bounds".
test("an average over 40 points that is filled in a loop, for 50 to 61 responses", async () => {
  const run = await compile(`
    data { int N; vector[N] x; array[N] int y; int M; vector[M] z; }
    parameters { real a; real b; real<lower=0> c; }
    transformed parameters {
      vector[N] log_lik;
      for (n in 1:N) {
        vector[M] l;
        for (m in 1:M) l[m] = bernoulli_logit_lpmf(y[n] | a + (b + c * z[m]) * x[n]);
        log_lik[n] = log_sum_exp(l) - log(M);
      }
    }
    model { a ~ std_normal(); b ~ std_normal(); c ~ std_normal(); target += sum(log_lik); }`);
  const list = (length, value) => Array.from({ length }, (_, i) => value(i));
  const x = (i) => (i % 21) / 5 - 2;
  const data = (N) => ({ N, x: list(N, x), y: list(N, (i) => i % 2), M: 40, z: list(40, x) });
  const sizes = list(12, (i) => data(50 + i));
  const [{ predicted }] = await run(data(0), sizes, { chains: 1, warmup: 150, samples: 1 });
  assert.ok(predicted.every(({ values }) => values.every((value) => value < 0)));
});

// stanli 0.46.0 stopped here: "index 0 out of range".
test("options that each can be chosen only once", async () => {
  const run = await compile(`
    data { int N; array[N] int y; }
    parameters { vector[3] value; }
    transformed parameters {
      vector[N] log_lik;
      {
        array[3] int left = {1, 2, 3};
        int size = 3;
        for (n in 1:N) {
          int place = 0;
          for (k in 1:size) if (left[k] == y[n]) place = k;
          log_lik[n] = place ? categorical_logit_lpmf(place | value[left[1:size]]) : negative_infinity();
          if (place) {
            for (k in place:(size - 1)) left[k] = left[k + 1];
            size -= 1;
          }
        }
      }
    }
    model { value ~ std_normal(); target += sum(log_lik); }`);
  const data = { N: 3, y: [2, 3, 1] };
  const [{ columns }] = await run(data, null, { chains: 1, warmup: 150, samples: 1 });
  assert.ok(columns["log_lik.1"][0] < 0);
  assert.equal(columns["log_lik.3"][0], 0); // the last option is certain
});

for (const [file, { truth, trials, posterior, predictions }] of Object.entries(reference)) {
  const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const code = text.match(/const model = `([^`]+)`/)?.[1] ?? text; // a demo has it in its page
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

test("demos/random_dot_motion: the accuracy and the mean response time of a diffusion", async () => {
  const page = readFileSync(
    new URL("../demos/random_dot_motion/index.html", import.meta.url),
    "utf8",
  );
  const run = await compile(withKnownParameters(page.match(/const model = `([^`]+)`/)[1]));
  const [k, a, t0, coherence, step] = [8, 1.4, 0.4, 0.128, 0.005];
  const y = Array.from({ length: 3200 }, (_, i) => (i - 1599.5) * step); // -8 to 8 seconds
  const data = { N: y.length, y, coherence: y.map(() => coherence), k, a, t0 };
  const [{ columns }] = await run(data, null, { chains: 1, warmup: 0, samples: 1, seed: 1 });
  const density = (n) => Math.exp(columns[`log_lik.${n}`][0]);
  const expect = (of) => y.reduce((sum, value, i) => sum + step * density(i + 1) * of(value), 0);
  const drift = k * coherence;
  const time = t0 + (a / (2 * drift)) * Math.tanh((a * drift) / 2);
  assert.ok(Math.abs(expect((value) => value > 0) - 1 / (1 + Math.exp(-a * drift))) < 1e-6);
  assert.ok(Math.abs(expect(Math.abs) - time) < 1e-6);
});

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
