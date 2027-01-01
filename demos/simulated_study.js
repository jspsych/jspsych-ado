// The study with simulated participants, before anybody takes part: does the sampler work, which designs are chosen for
// whom, and how close are the estimates? README.md (Recipes) says how to turn it on.
import { createADO } from "../src/index.js";
import { failure } from "../src/preload.js";

const STYLE = `
  :host { position: fixed; inset: 0; z-index: 9999; overflow: auto; background: white !important; forced-color-adjust: none; }
  @media print { :host { position: static; } }
  main {
    max-width: 640px; margin: 0 auto; padding: 24px 20px 60px; color: black;
    font: 16px/1.5 system-ui, sans-serif; text-align: left; direction: ltr;
  }
  h1 { font-size: 24px; margin: 0; }
  h2 { font-size: 18px; margin: 28px 0 4px; }
  p { margin: 4px 0; }
  strong { color: #b45309; }
  th, td { padding: 2px 14px 2px 0; text-align: right; }
  figure {
    display: inline-block; vertical-align: top; width: min-content; min-width: 290px; margin: 12px 28px 0 0;
    font-size: 14px;
  }
  figure table { border-spacing: 1px; font-size: 11px; line-height: 1; color: #666; }
  figure th { min-width: 40px; padding: 0 6px 0 0; font-weight: normal; white-space: nowrap; }
  figure td { min-width: 5px; padding: 0; background: #14804f; print-color-adjust: exact; }
  svg { display: block; width: 220px; height: 170px; margin: 8px 6px 32px 64px; overflow: visible; }
  text { font-size: 11px; fill: #666; }
  line { stroke: #ccc; }
  circle { fill: #14804f; opacity: 0.45; }
  .stuck { fill: #dc7009; opacity: 1; }
`;

const digits = (x, count = 3) => (Number.isInteger(x) ? x : +x.toPrecision(count));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const sorted = (list) => Float64Array.from(list).sort();
const quantile = (list, share) => sorted(list)[Math.floor(share * list.length)];
const escaped = (text) => new Option(text).innerHTML;

/** Let participants from the priors take part, one after another. The page shows only the report about them. */
export async function simulatedStudy(jsPsych, ado, participants = 40) {
  const host = document.createElement("simulated-study");
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${STYLE}</style><main>Preparing the model ...</main>`;
  const main = root.querySelector("main");
  try {
    await ado.ready();
    jsPsych.randomization.setSeed("1"); // the same study gives the same report
    const { config } = ado.toJSON();
    const prior = ado.draws();
    const names = Object.keys(prior).filter((name) => new Set(prior[name]).size > 1); // no constants
    const means = Object.fromEntries(names.map((name) => [name, { mean: mean(prior[name]) }]));
    const study = { config, prior, names, participants, sessions: [], errors: [] };
    study.start = performance.now();
    for (let n = 1; n <= participants; n++) {
      // Spread evenly over the prior of the first parameter, also as long as not all have taken part.
      const first = prior[names[0]];
      const draw = first.indexOf(quantile(first, (0.618 * n) % 1));
      const truth = {};
      const parameters = {};
      for (const name in prior) {
        truth[name] = prior[name][draw];
        set(parameters, name.split("."), truth[name]);
      }
      const copy = createADO(jsPsych, { ...config, seed: n });
      const answer = copy.simulate(parameters);
      try {
        await copy.ready(true);
        while (!copy.done) await copy.update(answer().data.response);
        const trials = copy.history;
        const estimates = [means, ...trials.map((trial) => trial.estimate)];
        const stuck = Object.values(estimates.at(-1)).some(({ rhat }) => rhat > 2);
        study.sessions.push({ truth, trials, estimates, stuck });
      } catch (error) {
        if (n === 1) throw error;
        study.errors.push(error.message); // a right model can fail for a few values that the priors allow
      }
      main.innerHTML = report(study);
    }
  } catch (error) {
    main.innerHTML = failure("The simulated study cannot continue.", error);
  }
  return new Promise(() => {}); // the experiment itself does not start
}

/** The draws have "cut.1" and "cut.2", but simulate() takes { cut: [-1, 1] }. */
function set(target, [key, next, ...rest], value) {
  if (next) set((target[key] ??= []), [next - 1, ...rest], value);
  else target[key] = value;
}

export const report = (study) =>
  aboutParticipants(study) + aboutSampler(study) + aboutDesigns(study) + aboutEstimates(study);

function aboutParticipants({ config, participants, sessions, errors, start }) {
  const n = sessions.length;
  const left = participants - n - errors.length;
  const seconds = ((performance.now() - start) / 1000 / n) * left;
  const lengths = sessions.map(({ trials }) => trials.length);
  const early = lengths.filter((length) => length < config.stop.trials);
  return `<h1>The study with simulated participants</h1>
    <p>${left ? `${n} of ${participants} so far, about ${Math.ceil(seconds / 10) * 10} seconds left.` : `${n} participants.`}
    Their parameters cover the whole range of the priors, and they answer as the model says.
    ${early.length ? `${early.length} of them ended early, the first after ${Math.min(...early)} trials.` : config.stop.sd ? "None of them ended early." : ""}
    ${errors.length ? `<strong>${errors.length} more could not answer.</strong> The first message: ${escaped(errors[0])}` : ""}</p>`;
}

function aboutSampler({ config, sessions }) {
  const stuck = sessions.filter((session) => session.stuck).length;
  const trials = sessions.flatMap((session) => session.trials);
  const failed = trials.filter((trial) => trial.error);
  const problems = [
    stuck &&
      `<strong>Not always. In ${stuck} of ${sessions.length} sessions the chains disagree at the end</strong> (R-hat above 2, orange points below), so the estimates are wrong. Usually, very different values explain the same answers, such as 2 and -2 for a in abs(a). Then give the parameter a limit that leaves only one of them, such as real&lt;lower=0> a.`,
    failed.length &&
      `<strong>${failed.length} of ${trials.length} fits failed</strong>, and these trials taught nothing. The first one, after ${escaped(JSON.stringify(failed[0].design))}: ${escaped(failed[0].error)}`,
    config.sampler.chains === 1 &&
      "Nobody can tell, because there is only one chain to sample with. Try it with two.",
  ].filter(Boolean);
  return `<h2>Does the sampler work?</h2>
    <p>${problems.join("</p><p>") || "Yes: the chains agree at the end of every session (R-hat below 2)."}</p>
    <p>If the browser's console shows warnings, read them first.</p>`;
}

function aboutDesigns(study) {
  const variables = Object.keys(study.sessions[0].trials[0].design);
  const advice =
    study.config.strategy === "random"
      ? "These questions were picked at random (strategy), so the fields do not show which ones are needed."
      : "If there are participants whom you do not expect, narrow the prior; if some whom you expect are missing, widen it. If the estimates of some participants are clearly off the line in the last charts, plan more trials, or offer more values where their fields are darkest: beyond the end of the list, as far as your task allows, or between two values that are far apart. A few may stay off the line with any list, because they answer almost at random.";
  return `<h2>Which designs are chosen for whom?</h2>
    <p>There is a table for every design variable with two or more numbers. Each column is a participant. The darker a field, the more
    often this value was chosen for them.</p>
    <p>${advice}</p>
    ${variables.map((name) => designTable(name, study)).join("")}`;
}

/** Which values of a design variable were chosen for whom: nothing if they are not numbers, or always the same. */
function designTable(name, { config: { designs }, names, sessions }) {
  const offered = Array.isArray(designs) ? designs.map((d) => d[name]) : [designs[name]].flat();
  const values = [...new Set(sorted(offered.filter((value) => !isNaN(value))))].reverse();
  if (values.length < 2) return "";
  const people = sessions.map(({ truth, trials }) => {
    const chosen = trials.map(({ design }) => Number(design[name]));
    return { truth, chosen, usual: mean(chosen.map((value) => values.indexOf(value))) };
  });
  // In the order of the parameter that says most about the choices: it sorts most pairs of participants as their choices
  // do, or the other way round.
  const relation = (parameter) => {
    const sign = (a, b) =>
      Math.sign((a.truth[parameter] - b.truth[parameter]) * (a.usual - b.usual));
    return Math.abs(mean(people.flatMap((a) => people.map((b) => sign(a, b)))));
  };
  const [axis] = [...names].sort((a, b) => relation(b) - relation(a));
  people.sort((a, b) => a.truth[axis] - b.truth[axis]);
  const size = Math.ceil(values.length / 30); // of many values, neighbors share a row
  const rows = values.map((high, i) => {
    if (i % size) return "";
    const group = values.slice(i, i + size);
    const share = ({ chosen }) => chosen.filter((x) => group.includes(x)).length / chosen.length;
    const cells = people.map((one) => `<td style="opacity: ${Math.sqrt(share(one))}">`);
    const low = group.length > 1 ? `${digits(group.at(-1), 6)} to ` : "";
    return `<tr><th>${low}${digits(high, 6)}${cells.join("")}`;
  });
  // Not less than 98%: it would leave out what the most unusual participants need.
  const all = people.flatMap(({ chosen }) => chosen);
  const [from, to] = [0.01, 0.99].map((share) => digits(quantile(all, share), 6));
  const [least, most] = [people[0], people.at(-1)].map(({ truth }) => digits(truth[axis]));
  return `<figure><b>${name}</b>: ${from} to ${to} in 98% of the trials<table>${rows.join("")}</table>
    Left to right: true ${axis} from ${least} to ${most}</figure>`;
}

function aboutEstimates({ config, prior, names, sessions }) {
  const quarters = [0, 1, 2, 3, 4].map((quarter) => Math.ceil((quarter * config.stop.trials) / 4));
  const columns = [...new Set(quarters)];
  const rows = names.map((name) => {
    const isPositive = prior[name].every((value) => value > 0);
    const f = isPositive ? Math.log : Number;
    const error = (trials) => {
      const errors = sessions.map(({ truth, estimates }) => {
        const estimate = estimates[trials] ?? estimates.at(-1); // the session may have ended earlier
        return Math.abs(f(estimate[name].mean) - f(truth[name]));
      });
      const off = mean(errors);
      return isPositive ? `${Math.round(100 * (Math.exp(off) - 1))}%` : digits(off);
    };
    return `<tr><td>${[name, ...columns.map(error)].join("<td>")}`;
  });
  return `<h2>How close are the estimates?</h2>
    <table><tr><th>${["Trials", ...columns].join("<th>")}${rows.join("")}</table>
    <p>On average, the estimates are this far from the true value, in % (100% is twice or half of it) or, if a parameter
    can be 0 or below, in its own unit. With 0 trials, everybody gets the mean of the prior: if a row hardly gets better
    than that, the trials teach little about this parameter. A small rise later is chance.</p>
    <p>In the charts, each point is a participant, and on the line, the estimate is right.</p>
    ${names.map((name) => chart(name, sessions)).join("")}`;
}

/** A point for each participant: across is the true value, and up is the last estimate. */
function chart(name, sessions) {
  const points = sessions.map(({ truth, estimates }) => [truth[name], estimates.at(-1)[name].mean]);
  const [low, high] = [Math.min(...points.flat()), Math.max(...points.flat())];
  const f = low > 0 && high > 8 * low ? Math.log : Number;
  const at = (x) => (100 * (f(x) - f(low))) / (f(high) - f(low) || 1); // in percent
  const circles = points.map(
    ([x, y], i) =>
      `<circle cx="${at(x)}%" cy="${100 - at(y)}%" r="3.5" class="${sessions[i].stuck ? "stuck" : ""}" />`,
  );
  return `<figure><b>${name}</b>, estimated${f === Math.log ? " (logarithmic axes)" : ""}<svg>
    <line x1="0%" y1="100%" x2="100%" y2="0%" />${circles.join("")}
    <text x="-10" dy="4" text-anchor="end">${digits(high)}</text>
    <text x="-10" y="100%" dy="4" text-anchor="end">${digits(low)}</text>
    <text y="100%" dy="16">${digits(low)}</text>
    <text x="100%" y="100%" dy="16" text-anchor="end">${digits(high)}</text>
    <text x="50%" y="100%" dy="29" text-anchor="middle">true value</text>
  </svg></figure>`;
}
