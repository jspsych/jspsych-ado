// Compile and run Stan programs in the browser (stanli, one shared engine per page).
import { createRuntime } from "../core/stanli/index.js";

const engine = createRuntime({ maxWorkers: 1 }); // starts no worker before the first compile()

/** Load the engine. The second worker starts later, because Safari downloads twice what two of them ask for at once. */
async function load() {
  await engine.preload({ signal: AbortSignal.timeout(300000) });
  engine.configure({ maxWorkers: 2 });
}

/**
 * Compile Stan source; resolves to run(data, questions, sampler) -> one fit per chain. `questions` is a list of data for
 * the same program: fit.predicted[i].values holds its log_lik at every posterior draw, one draw after another, and with
 * `density` fit.predicted[i].lp the log density of the model block. The chains share out `starts`, draws like those in
 * fit.unconstrained, and each begins at the most probable of its own. A run may take `seconds`.
 */
export async function compile(code) {
  const signal = AbortSignal.timeout(300000); // with the download of the compiler
  const [{ mir, warnings }] = await Promise.all([engine.compile({ code, signal }), load()]).catch(
    (error) => {
      throw new Error(error.message.replace(/^0\n/, "")); // the tag of an OCaml array, which stanli joins with the messages
    },
  );
  for (const warning of warnings) console.warn(`jspsych-ado: ${warning}`);
  return (data, questions, { chains, density, starts = [], seconds = 30, ...sampler }) => {
    const signal = AbortSignal.timeout(1000 * seconds);
    const fits = Array.from({ length: chains }, (_, i) =>
      engine.sample({
        mir,
        data: json(data),
        predict: questions && { data: questions.map(json), output: "log_lik", density },
        starts: starts.filter((_, j) => j % chains === i),
        chainId: i + 1,
        signal,
        ...sampler,
      }),
    );
    return Promise.all(fits).catch(async (error) => {
      await load().catch(() => {}); // again: a run that takes too long ends the workers, which all procedures share
      if (error.name === "TimeoutError")
        throw new Error(`The fit took more than ${seconds} seconds.`);
      throw error;
    });
  };
}

/** Not left to stanli, which writes -0 as -0.0, and Stan refuses that for an int. Infinity needs the quotes. */
const json = (data) =>
  JSON.stringify(data, (_, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x));

/** The program without comments, and with empty strings (messages in print and reject). */
export const plain = (code) =>
  code.replace(/"[^"\n]*"|\/\/.*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? '""' : ""));

/** The same program with its parameters moved to data, so that it can be evaluated at known values. */
export function withKnownParameters(code) {
  const start = /\b(functions|(?:transformed )?(?:data|parameters)|model|generated quantities) ?\{/;
  const parts = plain(code).replace(/\s+/g, " ").split(start);
  const block = (name) => /.*(?=})/.exec(parts[parts.indexOf(name) + 1])?.[0] ?? "";
  return `functions {${block("functions")}}
data {${block("data")}${block("parameters")}}
transformed data {${block("transformed data")}}
transformed parameters {${block("transformed parameters")}}
generated quantities {${block("generated quantities")}}`;
}
