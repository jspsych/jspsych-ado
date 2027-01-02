// Checks the options of createADO() and fills in the defaults, so that a mistake stops the page and not a participant.
const OPTIONS = {
  "": ["model", "designs", "responses", "data", "stop", "sampler", "strategy", "seed", "label"],
  "stop.": ["trials", "sd", "min_trials"],
  "sampler.": ["chains", "warmup", "samples"],
  "responses.": ["min", "max", "steps"],
};

const isCount = (x) => Number.isInteger(x) && x > 0;
const isNumeric = (x) =>
  Array.isArray(x)
    ? x.length > 0 && x.every(isNumeric)
    : typeof x === "boolean" || Number.isFinite(x);

export function checkConfig(jsPsych, config) {
  const need = (ok, message) => {
    if (!ok) throw new Error(`createADO: ${message}`);
  };
  const only = (path, object, known = OPTIONS[path]) => {
    const what = path ? `\`${path.slice(0, -1)}\`` : "the second argument";
    need(Object(object) === object, `${what} must be { ${known[0]}: ... }.`);
    for (const name of Object.keys(object))
      need(known.includes(name), `there is no option ${path}${name}; use ${known.join(", ")}.`);
  };
  need(jsPsych?.version, "the first argument must be what initJsPsych() returned.");
  need(jsPsych.adaptive, `this needs jsPsych 8.4 or later; the page has ${jsPsych.version()}.`);
  only("", config);
  const {
    model,
    designs,
    responses = [0, 1],
    data = {},
    stop = {},
    sampler: given = {},
    strategy = "ado",
    label,
  } = config;
  const { chains = 2, warmup = 500, samples = 500 } = given;
  const sampler = { chains, warmup, samples };
  const seed = config.seed ?? Math.floor(Math.random() * 2 ** 31);

  need(typeof model === "string", "`model` must be Stan code or the address of a .stan file.");
  need(seed === seed >>> 0, "`seed` must be a whole number from 0 to 4294967295.");
  need(
    strategy === "ado" || strategy === "random",
    `\`strategy\` must be "ado" or "random"; got ${JSON.stringify(strategy)}.`,
  );
  only("sampler.", given);
  need(
    [chains, warmup, samples].every(isCount) && warmup >= 150 && samples >= 4,
    "`sampler` takes whole numbers: at least 4 samples, and a warmup of at least 150, because with less Stan does not adapt to the model.",
  );

  only("stop.", stop);
  need(
    isCount(stop.trials),
    "say after how many trials to stop at the latest, for example stop: { trials: 40 }.",
  );
  if (stop.sd !== undefined || stop.min_trials !== undefined) {
    const limits = Object.values(Object(stop.sd));
    need(
      limits.length && limits.every((sd) => sd > 0),
      "`stop.sd` must name parameters, each with a limit above 0, for example { log_k: 0.1 }.",
    );
    need(
      isCount(stop.min_trials) && stop.min_trials < stop.trials,
      "`stop.sd` also needs `stop.min_trials`, below `stop.trials`: the first few estimates can look precise by chance.",
    );
  }

  if (Array.isArray(responses))
    need(
      responses.length > 1 && responses.every(Number.isFinite),
      "`responses` must be a list of numbers, or { min, max }.",
    );
  else {
    only("responses.", responses);
    const { min, max, steps = 100 } = responses;
    need(
      [min, max].every(Number.isFinite) && min < max && isCount(steps),
      "`responses` needs finite numbers: a min that is smaller than its max, and a whole number of `steps`.",
    );
  }

  // { min: 1, max: 10, step: 3 } -> [1, 4, 7, 10], also in what toJSON() saves.
  const isObject = (x) => Object(x) === x && !Array.isArray(x);
  for (const name of isObject(designs) ? Object.keys(designs) : []) {
    const range = designs[name];
    if (!isObject(range)) continue;
    only(`designs.${name}.`, range, ["min", "max", "step"]);
    const { min, max, step } = range;
    const steps = Math.floor((max - min) / step + 1e-9);
    need(
      [min, max, step].every(Number.isFinite) && min < max && isCount(steps) && steps < 1e5,
      `\`designs.${name}\` needs finite numbers: a min, a larger max, and a step that gives 2 to 100000 values.`,
    );
    // 3 * 0.1 is 0.30000000000000004, and participants would read that. But Math.PI must not become 3.14159265359.
    const places = Math.max(0, 12 - Math.ceil(Math.log10(Math.max(-min, max))));
    const round = (x, more) => Number(x.toFixed(places + more)) + 0; // -0 + 0 is 0
    const tidy = (x) => (round(x, 0) === round(x, 2) ? round(x, 0) : x);
    designs[name] = Array.from({ length: steps + 1 }, (_, i) =>
      tidy(Math.min(max, min + i * step)),
    );
  }

  const count = Array.isArray(designs)
    ? designs.length
    : Object.values(designs ?? {}).reduce((n, values) => n * [values].flat().length, 1);
  const answers = Array.isArray(responses) ? responses.length : (responses.steps ?? 100);
  need(
    count * answers * samples < 2 ** 28, // numbers of 8 bytes, so 2 GB from each chain
    `a browser cannot compare ${count} designs with ${answers} possible responses each. Use fewer designs or responses.`,
  );
  const grid = Array.isArray(designs) ? designs : combinations(designs ?? {});
  need(
    grid.length && Object.keys(grid[0]).length,
    "`designs` must be { name: [values], ... } or a list of designs.",
  );
  // Numbers, true/false and lists of numbers are sent to the model; text, such as the name of an image, is not.
  const variables = Object.keys(grid[0]).filter((name) => grid.some((d) => isNumeric(d[name])));
  for (const name of variables) {
    need(!(name in data), `${name} is in \`data\` and in \`designs\`.`);
    const bad = grid.find((design) => !isNumeric(design[name]));
    need(!bad, `no number for ${name}, but ${bad?.[name]}, in the design ${JSON.stringify(bad)}`);
  }
  for (const name of ["N", "y", "answered"])
    need(!(name in data || variables.includes(name)), `the library sets ${name}; remove yours.`);

  return {
    settings: { model, designs, responses, data, stop, sampler, strategy, seed, label },
    designs: [...new Map(grid.map((design) => [JSON.stringify(design), design])).values()], // each once
    variables,
  };
}

/** { a: [1, 2], b: [3, 4] } -> every combination. A single value is taken as a list of one. */
function combinations(axes) {
  return Object.entries(axes).reduce(
    (designs, [name, values]) =>
      designs.flatMap((design) => [values].flat().map((value) => ({ ...design, [name]: value }))),
    [{}],
  );
}
