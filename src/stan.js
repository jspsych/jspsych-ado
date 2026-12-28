// Compile and run Stan programs in the browser (stanli, one shared engine per page).
import { createRuntime } from "../core/stanli/index.js";

const engine = createRuntime({ maxWorkers: 1 }); // starts no worker before the first compile()

/** Load the engine; again if a run took too long, because that ends the workers, which all procedures share. */
async function load() {
  const signal = AbortSignal.timeout(300000);
  await engine.preload({ signal });
  engine.configure({ maxWorkers: 2 }); // only now, because Safari downloads twice what two of them ask for at once
  await engine.preload({ signal });
}

/**
 * Compile Stan source; resolves to run(data, questions, sampler) -> one fit per chain. `questions` is a list of data for
 * the same program: fit.predicted[i].values holds its log_lik at every posterior draw, one draw after another, and with
 * `density` fit.predicted[i].lp the log density of the model block. A run may take `seconds`.
 */
export async function compile(code) {
  const signal = AbortSignal.timeout(300000); // with the download of the compiler
  const [{ mir, warnings }] = await Promise.all([engine.compile({ code, signal }), load()]).catch(
    (error) => {
      throw new Error(error.message.replace(/^0\n/, "")); // the tag of an OCaml array, which stanli joins with the messages
    },
  );
  for (const warning of warnings) console.warn(`jspsych-ado: ${warning}`);
  return async (data, questions, { chains, density, seconds = 30, ...sampler }) => {
    await load();
    const signal = AbortSignal.timeout(1000 * seconds);
    return Promise.all(
      Array.from({ length: chains }, (_, i) =>
        engine.sample({
          mir,
          data,
          predict: questions && { data: questions, output: "log_lik", density },
          chainId: i + 1,
          signal,
          ...sampler,
        }),
      ),
    );
  };
}

/** The same program with its parameters moved to data, so that it can be evaluated at known values. */
export function withKnownParameters(code) {
  // Comments are removed and strings (messages in print and reject) emptied: they may hold braces.
  const src = code.replace(/"[^"\n]*"|\/\/.*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? '""' : ""));
  const header =
    /\b(functions|(?:transformed\s+)?(?:data|parameters)|model|generated\s+quantities)\s*\{/;
  const parts = src.split(header).map((part) => part.replace(/\s+/g, " "));
  const block = (name) => /.*(?=})/.exec(parts[parts.indexOf(name) + 1])?.[0] ?? "";
  return `functions {${block("functions")}}
data {${block("data")}${block("parameters")}}
transformed data {${block("transformed data")}}
transformed parameters {${block("transformed parameters")}}
generated quantities {${block("generated quantities")}}`;
}
