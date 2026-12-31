<p align="center">
  <img src="https://raw.githubusercontent.com/jspsych/jspsych-ado/main/jspsych-ado.png" alt="jspsych-ado — the adaptive loop: model → design → stimulus → response → update" width="180">
</p>

<h1 align="center">jspsych-ado</h1>

<p align="center"><strong>Adaptive design optimization (ADO), entirely in the browser, for jsPsych experiments.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/jspsych-ado">
    <img src="https://img.shields.io/npm/v/jspsych-ado.svg" alt="npm version">
  </a>
  <a href="https://github.com/jspsych/jspsych-ado/actions/workflows/ci.yml">
    <img src="https://github.com/jspsych/jspsych-ado/actions/workflows/ci.yml/badge.svg" alt="CI">
  </a>
  <a href="https://github.com/jspsych/jspsych-ado/blob/main/LICENSE">
    <img src="https://img.shields.io/npm/l/jspsych-ado.svg" alt="MIT license">
  </a>
</p>

In a [jsPsych](https://www.jspsych.org) experiment with ADO, each trial shows one of the designs that are expected to teach you the most about this participant. A design is what you vary from trial to trial, such as two amounts and a delay.

You write the model in [Stan](https://mc-stan.org). The participant's browser compiles it, fits it after every response, and picks the next design. There is no server and nothing to build. Try [a demo](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/). [The website](https://jspsych.github.io/jspsych-ado/) has guides, the math behind the method, and an example that runs in the page.

## Quick start

Save this as `study.html` and open it in a browser.

```html
<!doctype html>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width" />
<script src="https://unpkg.com/jspsych@8.5.0"></script>
<script src="https://unpkg.com/@jspsych/plugin-html-button-response@2.1.0"></script>
<link href="https://unpkg.com/jspsych@8.5.0/css/jspsych.css" rel="stylesheet" />

<script type="module">
  import { createADO, models } from "https://unpkg.com/jspsych-ado@0.4.0/src/index.js";

  const jsPsych = initJsPsych({ on_finish: () => jsPsych.data.displayData("csv") });

  const ado = createADO(jsPsych, {
    model: models.hyperbolic,
    designs: {
      t_ss: 0,
      t_ll: [2, 7, 14, 30, 90, 180, 365],
      r_ss: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75],
      r_ll: 80,
    },
    stop: { trials: 40 },
  });

  const choice = {
    timeline: [
      {
        type: jsPsychHtmlButtonResponse,
        stimulus: () =>
          `$${ado.design.r_ss} now, or $${ado.design.r_ll} in ${ado.design.t_ll} days?`,
        choices: ["Now", "Later"], // the response is 0 or 1, and this model takes 1 as "later"
        on_finish: (data) => ado.update(data.response),
      },
    ],
    loop_function: () => !ado.done,
  };

  jsPsych.run([ado.preload(), choice]);
</script>
```

`createADO()` returns an adaptive procedure, used like jsPsych's own [staircases](https://github.com/jspsych/jsPsych/blob/main/docs/reference/jspsych-adaptive.md). Three rules:

1. **Put `ado.preload()` before the first adaptive trial.** It waits until the model is ready, and stops with a message if the program does not compile or contradicts itself. It cannot know whether the formula is the one you meant. Loading starts at `createADO()`, so instructions before `ado.preload()` hide the wait.
2. **Return `ado.update()` from the `on_finish` of the trial that collects the response**, so that jsPsych waits for the next design. Without `return`, the experiment ends at the first adaptive trial; without `ado.update()`, the same design comes again and again.
3. **Read `ado.design` inside a function**, as `stimulus` does above. After `update()` it is already the next design, so feedback about the last answer uses `ado.history.at(-1)`.

## `createADO(jsPsych, config)`

| Option      | Default                                    |                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`     | _required_                                 | Stan code, or the address of a `.stan` file: `models` has the built-in ones, and `"my_model.stan"` is a file next to your page (which a page opened by double-clicking cannot read).                                                                       |
| `designs`   | _required_                                 | `{ name: values, ... }` for every combination or, if values belong together, a list: `[{ size: 20, image: "a.png" }, ...]`. Numbers, and lists of numbers that are equally long, go to the model; text is only carried along. More designs, fewer repeats. |
| `stop`      | _required_                                 | `{ trials: 40 }`, or also earlier, [when the estimates are precise](#recipes).                                                                                                                                                                             |
| `responses` | `[0, 1]`                                   | The values that the response, `y` in Stan, can take: a list, or a range `{ min, max, steps: 100 }` for any number.                                                                                                                                         |
| `data`      |                                            | More data for the Stan program, such as the parameters of its priors.                                                                                                                                                                                      |
| `strategy`  | `"ado"`                                    | `"random"` picks designs at random, as a comparison condition.                                                                                                                                                                                             |
| `sampler`   | `{ chains: 2, warmup: 500, samples: 500 }` | How Stan samples. The warmup must be at least 150.                                                                                                                                                                                                         |
| `seed`      | random                                     | The same seed and responses give the same designs.                                                                                                                                                                                                         |
| `label`     |                                            | A name for this procedure in the data.                                                                                                                                                                                                                     |

| Member                          |                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design`                        | What to show next: a random one of the most informative designs (at least 90% as informative as the best or, if fewer than three are, one of the best three, but none less than half as informative). The design just shown is skipped if two others qualify. Also called `level`, as in jsPsych's staircases. |
| `update(response)`              | Records the response and chooses the next design. `true` and `false` count as 1 and 0. `null` means that nobody responded: the trial counts but teaches nothing.                                                                                                                                               |
| `done`, `stop_reason`           | Whether to stop, and why: `"trials"`, `"sd"` or `"error"`.                                                                                                                                                                                                                                                     |
| `estimate()`                    | `{ k: { mean, sd, rhat }, ... }`, or `null` before the first trial.                                                                                                                                                                                                                                            |
| `draws()`                       | The values that Stan drew for `estimate()`, for charts and calculations of your own: a `Float64Array` for each name. Values at the same position belong together. Before the first trial they are from the priors, and `null` until the model is ready.                                                        |
| `history`, `trial_count`        | One `{ trial, design, information, response, estimate }` per trial, with an `error` if the fit failed.                                                                                                                                                                                                         |
| `preload({ message })`          | The trial that waits for the model and shows `message` meanwhile. `await ado.ready()` is the same wait outside a timeline, but `simulate()` needs `preload()`.                                                                                                                                                 |
| `simulate(parameters, respond)` | A simulated participant; see [Recipes](#recipes).                                                                                                                                                                                                                                                              |
| `toJSON()`                      | The whole run, to save or to repeat.                                                                                                                                                                                                                                                                           |

`update()` also saves these columns with the trial:

| Column                                   |                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `r_ss`, `t_ll`, ...                      | The design, under your own names.                                                                            |
| `ado_trial`, `ado_response`, `ado_label` | The number of the trial, the value of `y`, and the label.                                                    |
| `ado_information`                        | How much the design was expected to teach: the mutual information, in nats.                                  |
| `post_mean_k`, `post_sd_k`, ...          | The estimates after this trial.                                                                              |
| `ado_rhat`                               | The largest R-hat. Single early trials above 1.05 are normal; if later ones are too, use a longer `sampler`. |
| `ado_error`                              | What went wrong, if anything did.                                                                            |

If a fit fails or takes more than 30 seconds, the trial teaches nothing and the participant goes on. A mistake in the experiment, such as a value that is not in `responses`, ends it with a message; jsPsych's `on_finish` still receives all data. But an error in your own functions, such as `data.response.toLowerCase()` when nobody responded, stops jsPsych without a message and without its `on_finish`, as in any experiment.

### Built-in models

| `models.`              | Design variables                                  | `y`                                                                                                 | Parameters           |
| ---------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------- |
| `hyperbolic`           | `t_ss`, `t_ll` (delays), `r_ss`, `r_ll` (amounts) | 1 = chose the later reward                                                                          | `k`, `tau`, `log_k`  |
| `weber_dots`           | `n_blue`, `n_yellow`                              | 1 = correct                                                                                         | `w`                  |
| `magnitude_estimation` | `s`                                               | the logarithm of the estimate, which must be above 0; for example `responses: { min: -5, max: 14 }` | `loga`, `b`, `sigma` |

The priors are part of the model: check that they suit your units and participants, or copy [the file](https://github.com/jspsych/jspsych-ado/tree/main/src/models) and change them. For example, `tau` in `hyperbolic`, the consistency, is per unit of money, and its prior suits amounts up to about 1,000. With larger ones, divide the amounts by 100 for the model, or lower that prior.

## Writing a model

A model is the Stan program that you would use to analyze one participant's data. It takes `N` trials and reports `log_lik`, the log probability of each response, as for the [loo](https://mc-stan.org/loo/) package.

```stan
data {
  int<lower=0> N;                      // number of trials, 0 before the first one
  vector[N] delay;                     // your design variables, by name
  vector[N] amount;
  array[N] int<lower=0, upper=1> y;    // the responses: 1 = this amount later, 0 = 10 now
}
parameters {
  real<lower=0> k;
  real<lower=0> tau;
}
transformed parameters {
  vector[N] log_lik;
  for (n in 1:N)
    log_lik[n] = bernoulli_logit_lpmf(y[n] | tau * (amount[n] / (1 + k * delay[n]) - 10));
}
model {
  k ~ lognormal(-4, 2);
  tau ~ lognormal(-1, 1.5);
  target += sum(log_lik);
}
```

After each response the program is fitted to the trials so far. Then it gives the probability of every response to every design, which shows how much each design can teach. The demo [`risky_choice`](https://github.com/jspsych/jspsych-ado/blob/main/demos/risky_choice/index.html) shows step by step how an experiment uses a program of its own.

- Every parameter needs a prior: the first design is chosen from the priors alone. The number of parameters must not change during a session: if there is one for each trial, pass the number of trials as `data`.
- `log_lik[n]` depends on trial `n` and the parameters only, so no `mean(delay)`. If your model learns from earlier trials, declare `int<lower=0> answered` in `data`: rows 1 to `answered` are the answered trials, in order, and every other row is one possible next trial. So row `n` may use rows 1 to `min(n - 1, answered)`. What is learned from, such as a reward, must be a design variable: trials without a response are left out, so row `n` need not be trial `n`. For hidden states, write the recursion by hand: `hmm_marginal()` is very slow here.
- Give every response some probability, for example with a lapse rate. After a response that the model calls impossible (`negative_infinity()`), the fit fails. `ado.preload()` also tries impossible responses, so set no limits in the data blocks that they would break, such as `int<lower=0> left`.
- A rating with a lapse rate needs braces and brackets, with 5 options: `log_mix(lapse, -log(5), ordered_logistic_lpmf({y[n] + 1} | [eta]', cut))`. Without them, the Stan engine calculates something else (with `ordered_probit_lpmf` too), and `ado.preload()` says that the model block and `log_lik` disagree.
- Avoid `log(0)`, even where the result is right, as in `inv_logit(slope * log(x[n]))` for a blank trial with `x = 0`, or for a lapse rate of 0 in `log_sum_exp()`: Stan cannot calculate the gradient, so the fit after every such trial fails. Write `x[n] > 0 ? ... : 0`, or use `log_mix()`.
- A program with the likelihood in `model` (`y ~ ...`) and `log_lik` in `generated quantities` works too. `ado.preload()` checks that the two agree.
- Read the browser's console while you try the study. The Stan compiler's warnings are there, for example that `1 / 3` is 0.
- Every parameter, and every other single number that the program computes, appears in `estimate()` and in the data. The elements of a vector are called `cut.1`, `cut.2`, ..., also in `stop.sd`. Give the numbers in `generated quantities` no limits (`real x`, not `real<upper=100> x`): if a single draw exceeds one, all estimates of that trial are missing.

| Response                          | `responses`             | `y` in Stan                                                                                         | `ado.update()`                                                     |
| --------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| One of two buttons or keys        | `[0, 1]`                | `array[N] int<lower=0, upper=1> y`                                                                  | `data.response`, or `{ f: 0, j: 1 }[data.response?.toLowerCase()]` |
| One of three buttons, a rating    | `[0, 1, 2]`             | `array[N] int<lower=0, upper=2> y`, and `y[n] + 1` in `categorical_lpmf` or `ordered_logistic_lpmf` | `data.response`                                                    |
| A count                           | `[0, 1, 2, 3, 4, 5]`    | `array[N] int<lower=0, upper=5> y`                                                                  | the count                                                          |
| A choice and its response time    | `{ min: -5, max: 5 }`   | `vector[N] y`: the time in seconds, negative after an error                                         | see the demo `random_dot_motion`, linked below                     |
| A number, such as a response time | `{ min: 0, max: 5000 }` | `vector[N] y`                                                                                       | `data.rt`                                                          |

With Caps Lock on, jsPsych records `"F"` instead of `"f"`. A response is always one number. So a choice and its response time are a time with a sign, as in the demo [`random_dot_motion`](https://github.com/jspsych/jspsych-ado/blob/main/demos/random_dot_motion/index.html), which has the diffusion decision model ([guide](https://jspsych.github.io/jspsych-ado/guides/response-times)). The position of a click is its distance from a target, or the number of a cell in a grid ([recipe](https://jspsych.github.io/jspsych-ado/guides/recipes#use-the-position-of-a-click)).

If nobody responds in time, jsPsych records `null`, and the expressions in the last column pass that on. Never calculate with a missing response: `null + 1` is 1, an answer. The exception is a go/no-go task, where not responding is an answer: `ado.update(data.response !== null)`. The console then warns in each trial without a response; ignore it.

A range only serves to compare designs; a response outside it is still used, with a warning in the console. If the console warns before the first trial that the model expects responses outside it, the range is too narrow, or one of its 100 `steps` is larger than the noise. With a time limit in the model, ignore this warning. For a measurement without a key press or click, set `data.rt` before `ado.update()`; while it is `null`, the number is ignored.

A time limit removes the slowest response times and so biases the estimates. Set none, or tell the model about it: with `responses: { min: 0, max: 3000 }`, write `if (data.rt === null) data.rt = 3000` before `ado.update(data.rt)` (it is `undefined` if the block was ended during the trial), and use `lognormal_lccdf(3000 | ...)` for the trials with `y[n] >= 3000`.

## Recipes

**Try the study before anybody takes part.** In jsPsych's [simulation mode](https://www.jspsych.org/latest/overview/simulation/), the computer answers instead of a person. Add `simulation_options: ado.simulate({ k: 0.02, tau: 0.1 })` to the response trial, not inside a function, and start with `jsPsych.simulate(timeline)`. The option does nothing in a real run. The simulated participant follows the model with these parameters (a vector is given as `cut: [-1, 1]`), so you also see how many trials you need. With a range, all responses are within it, so nobody is late. To try a time limit, write the participant yourself: `simulation_options: () => ({ data: { rt: Math.exp(jsPsych.randomization.sampleNormal(mu, sigma)) } })`. If the trial records something other than `y`, add a function that turns `y` into it: `(y) => ({ rt: y })` for a response time, and for a key as below. Without an `rt`, the response time is 500 ms; it must be within the `trial_duration`.

**See what each answer teaches the model.** Add this to your page, and open it with `?dots=1` at the end of its address ([example](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/?dots=1)):

```js
import { posteriorDots } from "https://unpkg.com/jspsych-ado@0.4.0/demos/posterior_dots.js";

// After createADO(). For you, not for participants.
if (jsPsych.data.getURLVariable("dots")) {
  posteriorDots(ado);
}
```

Below the experiment, 100 dots for each parameter show where its value probably is. The first piles are the priors, which must cover every value that a participant may have. Then each answer moves some of the dots. Answer as one participant would, and check that `y` is the right value for your answer and that the dots move the right way: in the quick start, `k` gets smaller after "Later". If a pile never gets narrower or moves to one side, your answers teach nothing about that parameter: try other designs, or a simpler model. The data stay the same, and participants see nothing of this unless you send them an address with `dots`.

**Stop when the estimates are precise.**

```js
stop: { trials: 40, sd: { log_k: 0.2, tau: 0.2 }, min_trials: 15 },
```

This stops after 40 trials, or from the 15th on as soon as the posterior standard deviation of every listed parameter is below its limit. List the one for consistency (`tau`) too. Without it, a few answers that happen to agree can end the session of an inconsistent participant early, with an estimate that looks precise and is wrong. The standard deviations are estimates themselves, so set limits 10 to 20% below what you need. In the quick start, the limits above end 20 to 70% of the sessions within 25 trials, depending on the participant; try yours with simulated participants.

**Correct or incorrect.** Compute the right key from the design, before `update()` changes it:

```js
const right_key = () => (ado.design.n_blue > ado.design.n_yellow ? "f" : "j");
const wrong_key = () => (right_key() === "f" ? "j" : "f");
// in the trial that collects the response:
on_finish: (data) => {
  if (data.response === null) return ado.update(null); // too slow
  data.correct = jsPsych.pluginAPI.compareKeys(data.response, right_key()); // "F" is "f"
  return ado.update(data.correct);
},
simulation_options: ado.simulate({ w: 0.2 }, (y) => ({ response: y ? right_key() : wrong_key() })),
```

**Several parts, several blocks.** Put fixation, stimulus, response and feedback in the same `timeline`, and call `update()` in the trial that collects the response. For practice and a main task, create two procedures, each with its own `preload()` and `label`.

**A progress bar.** jsPsych counts a loop as one step. With a fixed number of trials, so without `sd`, write `{ timeline: [trial], repetitions: 40 }` instead of the loop.

**Mix two procedures.** Each needs its own `preload()` and `label`.

```js
const tracks = jsPsych.adaptive.createInterleaved([small, large]);
const question = ({ r_ss, r_ll, t_ll }) => `$${r_ss} now, or $${r_ll} in ${t_ll} days?`;
const mixed = {
  timeline: [
    {
      type: jsPsychHtmlButtonResponse,
      stimulus: () => question(tracks.next().level), // picks the procedure: call it once per trial, and first
      choices: () => ["Now", `In ${tracks.current.level.t_ll} days`], // everywhere else, use tracks.current
      on_finish: (data) => tracks.update(data.response),
    },
  ],
  loop_function: () => !tracks.done,
};
```

One of the two can be a staircase of jsPsych, which takes only `true` or `false`, also when nobody responded. To simulate, write `const a = small.simulate(...), b = large.simulate(...)` and `simulation_options: () => (tracks.current === small ? a : b)`.

**Save the whole run** in one row with `{ type: jsPsychCallFunction, func: () => ado.toJSON() }`. With the same version of the package, this repeats it in any browser, with the same designs and estimates unless a fit failed (`saved` is the `value` of that row):

```js
const again = createADO(jsPsych, saved.config);
await again.ready();
for (const { response } of saved.history) await again.update(response);
```

To continue a run in a second session, do this before `jsPsych.run()`, not during the experiment, and with more trials in total: `createADO(jsPsych, { ...saved.config, stop: { trials: 80 } })`.

## Browsers and hosting

- Chrome 103, Firefox 100 and Safari 16.4 or later, with jsPsych 8.4 or later.
- The first visit loads 3 MB (5.5 MB in a private window of Safari), or 9.6 MB from a server that does not compress files. With 3 MB, the model is ready after about 3 seconds at 25 Mbit/s, 5 at 9 Mbit/s and 18 at 1.6 Mbit/s. Later visits take less than one, if the server allows caching. JATOS sends 14 to 16 MB at every visit, so load the package from a CDN there.
- `update()` adds to the gap between trials: on a laptop 0.02 to 0.1 seconds for up to 500 designs with two responses. Time and memory grow with the number of designs times the number of responses, and a range counts as its `steps`: 100 designs with a range take 0.15 to 0.35 seconds, and 500 take 0.6 seconds and 1.6 GB of memory.
- Keep the full address of `src/index.js`, with the version, when you load the package from a CDN.
- An ordinary `<script>` cannot contain `import` statements. There, write `import("https://unpkg.com/jspsych-ado@0.4.0/src/index.js").then(({ createADO, models }) => { ... })` around the experiment.
- With a bundler: `npm install jspsych-ado`, then `import { createADO } from "jspsych-ado"`. Vite, webpack and jspsych-builder work; before version 8, Vite's development server needs `optimizeDeps: { exclude: ["jspsych-ado"] }`. With esbuild (`--format=esm`) or Rollup, also copy `worker.js`, `stanli.js`, `stanli-compiler.js` and `stanli.wasm` from `core/stanli`, and the folder `src/models`, next to your bundle. Parcel does not work.
- A Content-Security-Policy must allow `'wasm-unsafe-eval'` in `script-src`. If the package comes from another origin, such as a CDN, also allow that origin in `script-src` and `connect-src`, and `blob:` in `worker-src`. With Vite, also allow `data:` in `connect-src`.

Complete experiments are in [`demos/`](demos/). Coming from version 0.3? The [changelog](CHANGELOG.md) shows what replaces what.

## License

MIT; to cite the package, see [CITATION.cff](CITATION.cff). It contains [stanli](https://github.com/seantalts/stanli), a Stan compiler and sampler for the browser; see [its licenses](core/stanli/THIRD_PARTY_LICENSES.md).
