// Compares the ratings and the mean of log k behind the figures on the page "How it works" with the library, for the
// same questions and answers. It does not check choose(), chance() and range(). After a change of session.ts or of the
// model: `node --experimental-strip-types scripts/check-session.mjs`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createADO, models } from "../../src/index.js";
import "../../tests/node_worker.mjs";
import {
  PRIOR,
  learn,
  participants,
  rate,
} from "../src/components/PossibleParticipants/session.ts";

const jsPsych = {
  adaptive: {},
  version: () => "8.5.0",
  getInitSettings: () => ({}),
  getStartTime: () => false,
  data: { getLastTrialData: () => ({ values: () => [] }) },
};
const ado = createADO(jsPsych, {
  model: readFileSync(fileURLToPath(models.hyperbolic), "utf8"),
  designs: {
    t_ss: 0,
    t_ll: [2, 7, 14, 30, 60, 90, 180, 365],
    r_ss: Array.from({ length: 38 }, (_, i) => 2 * (i + 2)),
    r_ll: 80,
  },
  sampler: { chains: 4, warmup: 1000, samples: 4000 },
  stop: { trials: 10 },
  seed: 1,
});
await ado.ready();

let belief = PRIOR;
while (!ado.done) {
  const question = { now: ado.design.r_ss, days: ado.design.t_ll };
  const rating = rate(belief, question);
  // Somebody with k = 0.01 who presses the wrong button once.
  const waited = 80 / (1 + 0.01 * question.days) > question.now !== (ado.trial_count === 3);
  await ado.update(waited ? 1 : 0);

  belief = learn(belief, { ...question, waited });
  const dots = participants(belief, question);
  const mean = dots.reduce((total, { log_k }) => total + log_k, 0) / dots.length;
  const { trial, information, estimate } = ado.history.at(-1);
  console.log(trial, "rating", information, rating, "mean of log k", estimate.log_k.mean, mean);
  assert.ok(Math.abs(information - rating) < 0.02);
  assert.ok(Math.abs(estimate.log_k.mean - mean) < 0.1);
}
