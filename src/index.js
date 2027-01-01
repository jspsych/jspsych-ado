// Adaptive design optimization as a jsPsych adaptive procedure (jsPsych.adaptive, 8.4+).
import { checkConfig } from "./config.js";
import { focus, responseGrid, scoreDesigns, summarize } from "./information.js";
import { VERSION, failure, makePreloadPlugin } from "./preload.js";
import { compile, plain, withKnownParameters } from "./stan.js";

/** The built-in models: addresses of the .stan files in this package. */
export const models = {
  hyperbolic: new URL("./models/hyperbolic.stan", import.meta.url).href,
  weber_dots: new URL("./models/weber_dots.stan", import.meta.url).href,
  magnitude_estimation: new URL("./models/magnitude_estimation.stan", import.meta.url).href,
};

const NOT_READY =
  "The model has not been prepared. Put ado.preload() in the timeline before the first adaptive trial, and read ado.design and ado.done inside functions, as in stimulus: () => ado.design.x.";
const UPDATING =
  "ado.update() has not finished. Return its promise from on_finish, so that jsPsych waits for the next design: on_finish: (data) => ado.update(data.response).";

// Everybody's first fit is the same, so that a model that passed the author's own test cannot fail for a participant.
const FIRST_FIT = { chains: 2, warmup: 500, samples: 500, seed: 1, seconds: 300 };

/**
 * Create an adaptive procedure that picks one of the most informative designs for each trial. The types in index.d.ts
 * describe the options and members.
 */
export function createADO(jsPsych, config) {
  const { settings, designs, variables } = checkConfig(jsPsych, structuredClone(config));
  const { stop, sampler, seed, label } = settings;
  const isList = Array.isArray(settings.responses);
  const responses = responseGrid(settings.responses);
  const history = [];
  const participants = []; // simulated ones: each predicts the response to the next design
  let run, simulated, drawn;
  let estimate, posterior, scores; // from the last fit that worked
  // Values that the priors allow, for the chains of all later fits to start at. Stan's own starts ignore the priors, and
  // a chain that starts far from the right values may never get there.
  let starts;
  let next; // the design to show, with its score
  let stop_reason = null;
  let pending = NOT_READY; // why `design` cannot be read now, or null

  /** Data for the Stan program, one row per [design, response]. */
  const stanData = (rows, answered) => ({
    ...settings.data,
    N: rows.length,
    answered,
    y: rows.map(([, y]) => y),
    ...Object.fromEntries(
      variables.map((name) => [name, rows.map(([design]) => toNumber(design[name]))]),
    ),
  });
  const answeredRows = (trials) =>
    trials.filter((t) => t.response !== null && !t.error).map((t) => [t.design, t.response]);

  /** Fit the trials so far, and ask the program about every response to every design. */
  async function refit(trials) {
    const rows = answeredRows(trials);
    // Not if the model learns: then an answer can move the predictions far away from where the last fit expected them.
    const learns = /\banswered\b/.test(plain(settings.model));
    const grids = designs.map((_, d) =>
      isList || learns || !scores ? responses : focus(scores[d], settings.responses),
    );
    const possible = designs.flatMap((design, d) => grids[d].values.map((y) => [design, y]));
    const questions = [...rows, ...possible];
    const how = trials.length ? { ...sampler, seed, starts } : FIRST_FIT;
    const fits = await run(stanData(rows, rows.length), [stanData(questions, rows.length)], how);
    const [{ names, nParameters }] = fits;
    const chains = fits.map((fit) => fit.predicted[0]);
    if (chains[0].count !== questions.length)
      throw new Error(
        "The Stan program must report log_lik, a vector with the log probability of each of the N responses.",
      );
    scores = scoreDesigns(chains, rows.length, designs, grids);
    // Every parameter, and every other single number that the program computes.
    const reported = names.filter((name, i) => i < nParameters || !name.includes("."));
    estimate = Object.fromEntries(
      reported.map((name) => [name, summarize(fits.map((fit) => fit.columns[name]))]),
    );
    // Not later: the answers of a very consistent participant can look like a mistake in the model.
    if (!trials.length) {
      await checkModel(fits[0], questions);
      const n = fits[0].unconstrained.length / FIRST_FIT.samples;
      starts = fits.flatMap(({ unconstrained }) =>
        Array.from({ length: 20 }, (_, i) => unconstrained.slice(25 * i * n, (25 * i + 1) * n)),
      );
      // For each chain also the middle of Stan's own starts: if a prior is nearly flat, all the others are far away.
      for (let i = 0; i < sampler.chains; i++) starts.push(new Float64Array(n));
    }
    const draws = (name) => Float64Array.from(fits.flatMap((fit) => [...fit.columns[name]]));
    posterior = Object.fromEntries(reported.map((name) => [name, draws(name)]));
    if (trials.length < stop.trials && scores.some(({ failed }) => failed > 0.05))
      console.warn(
        `jspsych-ado: log_lik is not a number for some parameter values. The next fits may leave them out, so the estimates can be wrong. ${whyNaN(chains[0].reason)}`,
      );
  }

  /** Pick the next design, or stop. */
  function choose() {
    // The best design is often the one just shown, or the same two take turns. So pick one with at least 90% of the most
    // information, or, if fewer than three have that much, one of the best three (but never with less than half).
    const [best, , third = 0] = scores.map((s) => s.information).sort((a, b) => b - a);
    // 1e-9: exp() and log() differ between browsers in the last digit, and this must not decide between equal designs.
    const enough = Math.min(0.9 * best, Math.max(0.5 * best, third)) - 1e-9;
    const good = scores.filter((s) => settings.strategy === "random" || s.information >= enough);
    const others = good.filter((s) => s.design !== next?.design);
    const from = others.length > 1 ? others : good;
    next = from[Math.floor(from.length * uniform(seed, history.length))];
    const precise = () => Object.entries(stop.sd).every(([name, sd]) => estimate[name].sd <= sd);
    if (history.length >= stop.trials) stop_reason = "trials";
    else if (stop.sd && history.length >= stop.min_trials && precise()) stop_reason = "sd";
  }

  const prepared = (async () => {
    if (!settings.model.includes("{")) settings.model = await fetchText(settings.model);
    run = await compile(settings.model);
    await refit([]); // no trials yet: this samples the prior
    choose();
  })();
  prepared.catch(fail); // shown by preload()

  // Cleared here, not when the model is ready: a missing preload() must fail on fast connections too.
  const ready = async (inSimulation) => {
    await prepared;
    simulated ||= inSimulation;
    await predictParticipants();
    if (pending === NOT_READY) pending = null;
  };
  // Only in a simulated run, so that a real one cannot fail or wait because of a simulated participant.
  const predictParticipants = () =>
    simulated && Promise.all(participants.map((predict) => predict()));

  /** After a failure the procedure is done, and `design` keeps throwing the real cause. */
  function fail(error) {
    pending = error.message;
    stop_reason = "error";
  }

  /** End the experiment with a message on the screen, in the console and in the data. */
  function abort(error, row) {
    console.error(error);
    row.ado_error = error.message;
    const title = "The experiment cannot continue.";
    jsPsych.abortExperiment(failure(title, error), { ado_error: error.message }); // the first trial has no row yet
  }

  // Without the promise from update(), jsPsych starts the next trial at once. Whether its design is ready by then depends
  // on the participant's device, so this mistake always ends the experiment at the first adaptive trial.
  const lastRow = () => jsPsych.data.getLastTrialData().values()[0];
  const before = lastRow(); // of a trial that is not ours
  let finished; // the data of the last trial that is over
  let isAwaited;
  class Update extends Promise {
    // `await` and `return` in on_finish call this.
    then(...args) {
      isAwaited = true;
      return super.then(...args);
    }
  }
  const initSettings = jsPsych.getInitSettings();
  const { on_trial_finish } = initSettings;
  initSettings.on_trial_finish = (data) => {
    on_trial_finish(data);
    finished = lastRow();
    if (pending === UPDATING || isAwaited === false) abort(new Error(UPDATING), data ?? {});
  };

  async function update(response) {
    const last = lastRow();
    const row = last === before ? {} : last; // outside an experiment
    // The experiment or the block was ended during this trial.
    if (row === last && row.rt === undefined && row.response === undefined && isEnding(jsPsych))
      return;
    try {
      if (ado.done) throw new Error("ado.update() was called after the procedure was done.");
      if (row === finished) throw new Error(UPDATING); // its on_finish is over
      const trial = {
        trial: history.length + 1,
        design: next.design,
        response: checkResponse(response, row.rt === null),
        information: next.information,
      };
      save(row, {
        ...ado.design,
        ...(label && { ado_label: label }),
        ado_trial: trial.trial,
        ado_response: trial.response,
        ado_information: trial.information,
      });
      pending = UPDATING;
      // If the fit fails, the trial teaches nothing, but the participant should be able to finish.
      await refit([...history, trial]).catch((error) => {
        console.error(error);
        trial.error = row.ado_error = error.message;
      });
      history.push({ ...trial, estimate });
      choose();
      if (!stop_reason) await predictParticipants();
      pending = null;
      for (const [name, { mean, sd }] of Object.entries(estimate))
        Object.assign(row, { [`post_mean_${name}`]: mean, [`post_sd_${name}`]: sd });
      row.ado_rhat = Math.max(...Object.values(estimate).map((e) => e.rhat));
      return ado.design;
    } catch (error) {
      fail(error);
      // Rejecting alone would leave the participant on a blank page and skip the experiment's on_finish.
      if (jsPsych.getStartTime()) abort(error, row);
      if (row !== last) throw error; // not called for a trial
    }
  }

  const ado = {
    procedure: "ado",
    label,
    get design() {
      if (pending) throw new Error(pending);
      return structuredClone(next.design);
    },
    get level() {
      return ado.design;
    }, // the name that all jsPsych adaptive procedures share
    get done() {
      if (pending && !stop_reason) throw new Error(pending);
      return stop_reason !== null;
    },
    get stop_reason() {
      return stop_reason;
    },
    get trial_count() {
      return history.length;
    },
    get history() {
      return structuredClone(history);
    },
    estimate: () => (history.length ? structuredClone(estimate) : null),
    draws: () => structuredClone(posterior) ?? null,

    update(response) {
      isAwaited = false;
      return new Update((resolve) => resolve(update(response))); // Update.resolve() is wrong in Safari 26
    },
    ready,
    preload: (options) => ({ ...options, type: makePreloadPlugin(jsPsych, ready) }),

    simulate(parameters, respond = (y) => ({ response: y })) {
      // Finer than `steps`, so that small noise has its true size.
      const { values } = isList ? responses : responseGrid({ ...settings.responses, steps: 5000 });
      let known, chances;
      participants.push(async () => {
        const rows = answeredRows(history);
        const data = stanData([...rows, ...values.map((y) => [next.design, y])], rows.length);
        try {
          known ??= await compile(withKnownParameters(settings.model));
          const how = { chains: 1, warmup: 0, samples: 1, seed };
          const [{ columns }] = await known({ ...data, ...parameters }, null, how);
          chances = values.map((_, k) => Math.exp(columns[`log_lik.${rows.length + k + 1}`][0]));
          if (!(chances.reduce((a, b) => a + b) > 0))
            throw new Error(
              `with these values, none of the \`responses\` to ${JSON.stringify(next.design)} has a probability above 0.`,
            );
        } catch (error) {
          throw new Error(
            `ado.simulate() needs a value within its limits for every parameter, and these limits may not use \`transformed data\`: ${error.message}`,
          );
        }
      });
      return () => {
        if (!simulated) return {}; // jsPsych also calls this in real runs
        if (!chances)
          throw new Error(
            "Call ado.simulate() once, when you write the trial, and not inside a function.",
          );
        drawn = values[draw(chances, Math.random())];
        return { data: { rt: 500, ...respond(drawn) } };
      };
    },

    toJSON: () =>
      structuredClone({
        procedure: "ado",
        version: VERSION,
        label: label ?? null,
        done: stop_reason !== null,
        stop_reason,
        trial_count: history.length,
        estimate: ado.estimate(),
        history,
        config: settings,
      }),
  };
  return ado;

  /** Find mistakes in the model that nobody would notice, at the draws of `prior`, the first chain of the first fit. */
  async function checkModel(prior, questions) {
    const { count, values, reason } = prior.predicted[0];
    const wild = prior.names
      .slice(0, prior.nParameters)
      .find((name) => !(estimate[name].sd < 1e12)); // a flat prior gives draws around 1e16
    if (wild)
      throw new Error(
        `${wild} has no finite prior. Does every parameter have a prior, and one that rules out absurd values? Or does a number in \`generated quantities\` exceed its limits?`,
      );
    const unknown = Object.keys(stop.sd ?? {}).find((name) => !(name in estimate));
    if (unknown)
      throw new Error(
        `stop.sd: the model has no ${unknown}; it has ${Object.keys(estimate).join(", ")}.`,
      );
    const bad = scores.filter(({ failed }) => failed > 0.1); // rare numerical failures are normal in Stan
    if (bad.length) {
      // If Stan refuses a value in one row, all rows fail, and the design to blame is not known.
      const where =
        bad.length < scores.length ? ` at the design ${JSON.stringify(bad[0].design)}` : "";
      throw new Error(
        `log_lik is not a number for ${Math.round(100 * bad[0].failed)}% of the parameter values${where}. ${whyNaN(reason)}`,
      );
    }

    const K = responses.values.length;
    const draws = Array.from({ length: values.length / count }, (_, s) => s);
    // Below this, correct formulas such as log(1 - inv_logit(x)) are inaccurate, and it does not matter.
    const tiny = Math.log(1e-9 / responses.width);
    const often = (list, test) => list.filter(test).length > list.length / 10;
    const differ = (x, y) => Math.max(x, y) > tiny && Math.abs(x - y) > 1e-3; // false for NaN
    const earlier = Math.min(3, stop.trials - 1); // no list has more answered trials than a session
    const rounds = Array.from({ length: 8 }, (_, round) => {
      // Every design with a response drawn from the average prediction; in every other round, rare ones are likely too. In
      // random order, so that no design is always left out below. A trial is the index of a question.
      const trials = scores.map(({ chances }, d) => {
        const weights = round % 2 ? chances.map((p) => p ** 0.25) : chances;
        return d * K + draw(weights, uniform(round, d));
      });
      trials.sort((p, q) => uniform(round + 9, p) - uniform(round + 9, q));
      // Fewer until enough draws find all of these responses plausible.
      let many = trials.slice(0, stop.trials);
      const plausible = (s) => many.every((q) => values[s * count + q] > tiny);
      while (many.length > 1 && !often(draws, plausible)) many = many.filter((_, i) => i % 2);

      // Up to four trials: over the rounds, each follows the same and another design with the same and another response.
      const bit = (i) => ((2 * round) >> i) & 1; // bit(0) and bit(4) are 0
      const chain = [1, 2, 3, 4].slice(3 - earlier).map((i) => {
        const trial = trials[bit(i)] ?? trials[0];
        const other = bit(i) ^ bit(i - 1);
        // Of a range, some keep the response drawn above, because numbers that are one step apart are nearly the same.
        return isList || other ? trial - (trial % K) + ((trials[0] + other) % K) : trial;
      });
      // Lists of trials, and how many of them are answered.
      return [
        [many, many.length],
        // The trials of the chain one after another: each is the last possible next trial, and in the next list answered.
        ...chain.map((trial, k) => [
          [...chain.slice(0, k), ...(k < earlier ? [] : [trials.at(-1)]), trial],
          k,
        ]),
        [chain, chain.length],
      ];
    });
    // In one run, not in a loop with `await`: if that takes 5 seconds, a function created in the loop can see the
    // variables of an earlier round in Safari (https://github.com/oven-sh/WebKit/pull/657). The seed is that of `prior`,
    // so the draws are the same.
    const asked = rounds.flat();
    const rowsOf = (trials) => trials.map((q) => questions[q]);
    const lists = asked.map(([trials, answered]) => stanData(rowsOf(trials), answered));
    const how = { ...FIRST_FIT, chains: 1, density: true };
    const [{ predicted }] = await run(stanData([], 0), lists, how);
    asked.forEach((list, i) => list.push(predicted[i]));
    const at = ([, , { count, values }], s, n) => values[s * count + n]; // row n of a list
    const last = (list, s) => at(list, s, list[0].length - 1);

    // The log_lik of a first trial must be the same as among all possible ones, and that of a later trial the same once it
    // is answered as when it was possible, even after another possible one.
    const wrong = (s) =>
      asked.some((list) => differ(at(list, s, 0), values[s * count + list[0][0]])) ||
      rounds.some(([, ...chain]) =>
        chain.slice(1).some((list, k) => differ(at(list, s, k), last(chain[k], s))),
      );
    if (often(draws, wrong))
      throw new Error(
        "log_lik[n] must depend only on row n (its design and response) and the parameters, not on other rows, as with mean(x), y[n - 1], N or a bound such as upper=min(y). A model of sequential effects may also use the answered trials before row n: rows 1 to min(n - 1, answered).",
      );

    // The program may fail after answers that are impossible for a parameter value, but not after plausible ones.
    for (const [, ...chain] of rounds) {
      let able = draws; // those for which the answers so far are plausible
      for (const list of chain) {
        const [trials, answered, { reason }] = list;
        if (able.length > draws.length / 10 && able.every((s) => Number.isNaN(last(list, s))))
          throw new Error(
            `log_lik is not a number if N is ${trials.length} and the answered trials are ${JSON.stringify(rowsOf(trials.slice(0, answered)))}. ${whyNaN(reason)}`,
          );
        able = able.filter((s) => last(list, s) > tiny);
      }
    }

    if (scores.some(({ total }) => total > (isList ? 1.001 : 1.5)))
      throw new Error(
        `The probabilities of all responses to one design add up to more than 1. log_lik[n] must be the logarithm of the probability (or probability density) of y[n], as bernoulli_lpmf and normal_lpdf give it. ${isList ? "A density also needs a range, `responses: { min, max }`." : "If it is, use more `steps`: one of them is much larger than the noise."}`,
      );

    // Trials must change the model's log density by exactly the sum of their log_lik, but Stan may leave out constants.
    for (const [[, , { count: size, values: logLik, lp }]] of rounds) {
      const own = (s) => logLik.subarray(s * size, (s + 1) * size);
      const gaps = Float64Array.from(
        draws.filter((s) => own(s).every((x) => x > tiny)),
        (s) => lp[s] - prior.samplerStats[7 * s] - own(s).reduce((a, b) => a + b), // column 1 of 7: lp__ without trials
      ).sort(); // NaN comes last
      const constant = gaps[gaps.length >> 1];
      if (often(gaps, (gap) => !(Math.abs(gap - constant) < 1e-3 * size)))
        throw new Error(
          "The model block and log_lik disagree: adding trials must change the model's log density by exactly their log_lik. Is target += sum(log_lik) missing, is the likelihood counted twice, or are the two formulas different?",
        );
    }

    const most = scores.reduce((a, b) => (b.outside > a.outside ? b : a));
    if (most.outside > (isList ? 0.01 : 0.1))
      console.warn(
        `jspsych-ado: before the first trial, the model expects ${Math.round(100 * most.outside)}% of the responses to ${JSON.stringify(most.design)} to be outside \`responses\`. Is ${isList ? "the list complete" : "the range wide enough, with `steps` that are not much larger than the noise"}, and is log_lik the full log probability, with its constants?`,
      );
  }

  /** The value of y, or null. `missed`: jsPsych recorded no response, but null + 1 is 1 and null / 1000 is 0. */
  function checkResponse(response, missed) {
    const expected = drawn;
    drawn = undefined;
    const y = toNumber(response);
    const valid = isList ? settings.responses.includes(y) : Number.isFinite(y);
    const got = typeof response === "number" ? response : JSON.stringify(response);
    if (missed && valid)
      console.warn(
        `jspsych-ado: nobody responded in this trial, but ado.update() got ${got}. ${isList ? "It counts as an answer; if it is not one, pass null." : "It is ignored; if it is an answer, give the trial's data an rt first."}`,
      );
    if (y === null || (missed && !(isList && valid))) return null;
    if (!valid)
      throw new Error(
        `ado.update() needs ${isList ? `one of ${settings.responses.join(", ")}` : "a number"}, or null if there was no response; got ${got}.`,
      );
    if (y < settings.responses.min || y > settings.responses.max)
      console.warn(
        `jspsych-ado: ado.update() got ${got}, outside \`responses\`. It counts as an answer; is it in the unit of the model?`,
      );
    if (isList && expected !== undefined && y !== expected)
      throw new Error(
        `The simulated participant's response was y = ${expected}, but ado.update() got ${got}. The second argument of ado.simulate() must return what the trial records for each value of y.`,
      );
    return y;
  }
}

const toNumber = (x) => (typeof x === "boolean" ? Number(x) : x);

/** The index of one of these chances, for a random `u` in [0, 1). They need not add up to 1. */
function draw(chances, u) {
  let rest = u * chances.reduce((a, b) => a + b);
  const i = chances.findIndex((p) => (rest -= p) < 0);
  return i < 0 ? chances.length - 1 : i; // rounding
}

/** Save columns with a trial, but never over something that the trial itself recorded. */
function save(row, columns) {
  const taken = Object.keys(columns).find(
    (name) => name in row && JSON.stringify(row[name]) !== JSON.stringify(columns[name]),
  );
  if (taken)
    throw new Error(
      `The trial's data already has a column called ${taken}. Rename the design variable, and call ado.update() once per trial.`,
    );
  Object.assign(row, columns);
}

// jsPsych still calls on_finish for a trial that was cut short by abortExperiment() or abortCurrentTimeline(), without a
// response or an rt. These fields are not public; if they disappear, such a trial shows an error instead of the author's
// message, or counts as incorrect if on_finish compares the missing response with the right one.
const isEnding = (jsPsych) => jsPsych.timeline?.getLatestNode?.().parent?.shouldAbort;

/** What to look for if log_lik is not a number. */
const whyNaN = (reason) =>
  reason
    ? `Stan says: ${reason}`
    : "Is there a row without a value, or a 0 / 0? For an impossible response it must be negative_infinity(). Or does another line of `generated quantities` fail, as poisson_rng() does if the rate is too large?";

/** A number in [0, 1) that depends only on the seed and the trial, so that a run can be repeated exactly. */
function uniform(seed, trial) {
  let h = Math.imul(seed ^ Math.imul(trial + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

async function fetchText(url) {
  // Many servers let the browser keep a file for an hour: the author's changes would have no effect. The address of a
  // built-in model has the version in it.
  const cache = Object.values(models).includes(url) ? "default" : "no-cache";
  const reply = await fetch(url, { cache, signal: AbortSignal.timeout(300000) }).catch(() => null);
  if (reply?.ok) return reply.text();
  const why = reply
    ? `error ${reply.status}`
    : location.protocol === "file:"
      ? "a page opened by double-clicking cannot read other files; use a local web server"
      : "no connection, or blocked by the browser: see the console";
  throw new Error(`The model file ${url} could not be loaded (${why}).`);
}
