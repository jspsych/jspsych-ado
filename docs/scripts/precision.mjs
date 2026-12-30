// The numbers behind the chart on the first page: 1,000 simulated participants answer 40 questions
// each, once adaptive and once random. Run `node scripts/precision.mjs` (about 15 minutes) to write them again.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createADO, models } from "../../src/index.js";
import "../../tests/node_worker.mjs";

const model = readFileSync(fileURLToPath(models.hyperbolic), "utf8");
const PARTICIPANTS = 1000;
const PROCESSES = 4;
const BATCH = 20; // participants for one process, because Node's memory grows with every fit
const TRIALS = 40;

/** What 80 dollars in 30 days are worth today to somebody with this discount rate. */
const worth = (log_k) => 80 / (1 + 30 * Math.exp(log_k));

function generator(seed) {
  let state = seed;
  const uniform = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, normal };
}

/** How wrong the estimate is after each trial, in dollars. */
async function session(participant, strategy) {
  const { uniform, normal } = generator(participant + 1);
  const log_k = -4.2 + 1.3 * normal();
  const tau = Math.exp(Math.log(0.2) + 0.7 * normal());
  const jsPsych = {
    adaptive: {},
    version: () => "8.5.0",
    getInitSettings: () => ({}),
    getStartTime: () => false,
    data: { getLastTrialData: () => ({ values: () => [] }) },
  };
  const ado = createADO(jsPsych, {
    model,
    designs: {
      t_ss: 0,
      t_ll: [2, 7, 14, 30, 90, 180, 365],
      r_ss: Array.from({ length: 15 }, (_, i) => 5 * (i + 1)),
      r_ll: 80,
    },
    stop: { trials: TRIALS },
    seed: participant + 1,
    strategy,
  });
  await ado.ready();
  while (!ado.done) {
    const { t_ll, r_ss, r_ll } = ado.design;
    const later = 1 / (1 + Math.exp(-tau * (r_ll / (1 + Math.exp(log_k) * t_ll) - r_ss)));
    await ado.update(uniform() < later ? 1 : 0);
  }
  return ado.history.map(({ estimate }) => Math.abs(worth(estimate.log_k.mean) - worth(log_k)));
}

const first = process.argv[2];
if (first) {
  const errors = { ado: [], random: [] };
  for (let i = +first; i < +first + BATCH; i++)
    for (const strategy of ["ado", "random"]) errors[strategy].push(await session(i, strategy));
  process.stdout.write(JSON.stringify(errors));
} else {
  const parts = [];
  let next = 0;
  const work = async () => {
    while (next < PARTICIPANTS) {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), `${next}`], {
        stdio: ["ignore", "pipe", "inherit"],
      });
      next += BATCH;
      parts.push(JSON.parse((await child.stdout.toArray()).join("")));
    }
  };
  await Promise.all(Array.from({ length: PROCESSES }, work));
  const mean = (strategy) =>
    Array.from({ length: TRIALS }, (_, trial) => {
      const errors = parts.flatMap((p) => p[strategy].map((session) => session[trial]));
      return +(errors.reduce((a, b) => a + b) / errors.length).toFixed(2);
    });
  const file = new URL("../src/components/PrecisionChart/data.json", import.meta.url);
  writeFileSync(file, `${JSON.stringify({ adaptive: mean("ado"), random: mean("random") })}\n`);
}
