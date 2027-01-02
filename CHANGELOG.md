# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
While the package is pre-1.0, minor versions may include breaking changes.

## [0.5.1] - 2027-01-02

Experiments written for 0.5.0 work without changes, and a run that was saved with 0.5.0 gets the same questions. The
Stan engine is the same, so with esbuild or Rollup there is nothing to copy again.

- Fixed: the message of `createADO()` without options did not say what is missing.

In the demos:

- Every demo is a single file now. Copy one,
  [change the address of the package](https://jspsych.github.io/jspsych-ado/demos#copy-one), and open it with a
  double-click.
- `delay_discounting` ends with the estimate in words. Its charts are gone;
  [`posterior_charts.js` of 0.5.0](https://github.com/jspsych/jspsych-ado/blob/v0.5.0/demos/delay_discounting/posterior_charts.js)
  still draws them.
- Fixed in `delay_discounting` and `line_length_discrimination`: on a touch screen, the next question arrived with an
  option that looked chosen. The options look like jsPsych's own buttons now.
- Fixed in `halberda_dot_comparison`: with about 95 dots or more in one picture, the page froze.
- Fixed in `size_discrimination` and `magnitude_estimation`: VS Code's Live Server showed the code of the page instead of
  the experiment.

## [0.5.0] - 2027-01-01

Experiments that follow the documentation of 0.4 work without changes. Only a run that was saved with 0.4
(`ado.toJSON()`) has to be repeated or continued with 0.4, because 0.5 asks other questions after the same answers.
With esbuild or Rollup, copy the files of the engine next to your bundle again.

- A new demo, [`random_dot_motion`](https://jspsych.github.io/jspsych-ado/demos/random_dot_motion/), learns from the
  choice and from the response time, with the diffusion decision model. The guide
  [Choice and response time](https://jspsych.github.io/jspsych-ado/guides/response-times) explains it.
- A design variable can have a range of values: `{ min: 5, max: 75, step: 5 }` is short for 5, 10, ..., 75.
- `ado.draws()` gives the values that Stan drew for `estimate()`, for charts of your own.
- `demos/posterior_dots.js` shows them below a running experiment, as piles of dots that move with each answer
  ([example](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/?dots=1)). The README says how to turn it on in
  an experiment of your own while you test it.
- `demos/simulated_study.js` shows before a study which designs its priors need: 40 simulated participants take part, with
  parameters from the whole range of the priors, and the page reports which designs are chosen for whom, how far the
  estimates are off after more and more trials, and whether the sampler works
  ([example](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/?simulate=1)). The README says how to use it.
- Fixed: if a parameter was far from 1, such as a rate of 0.04, one of Stan's two chains could get stuck far from the
  right value and stay there for the rest of the session. With the diffusion decision model and a design variable with
  values up to 100, one parameter was then estimated 19 to 169 times too large, in 15 of 120 simulated sessions. Now all
  chains start at values that the priors allow, and this happened in none of the 120. In data from 0.4, you recognize
  such a session by an `ado_rhat` far above 2 in the last trials. With the built-in model of delay discounting, whose
  `k` is also small, it happened in none of 180 simulated sessions.
- The code of the demos is easier to follow. All demos have the same structure, each trial has a name, and
  comments say what `ado.design` and `ado.update()` are for.
- Two demos count in other units: `line_length_discrimination` and its model in pixels (`delta` is 1 to 20, for lines of
  200), and `delay_discounting_tutorial` in days instead of weeks.
- `line_length_discrimination` no longer takes the keys A, B and C, and `magnitude_estimation` has no option `?simulate=`
  any more. [The first recipe](https://jspsych.github.io/jspsych-ado/guides/recipes#try-the-study-with-simulated-participants)
  shows simulated participants in any experiment.
- The README is shorter: details about models, recipes and hosting are now only in the guides of the new [website](https://jspsych.github.io/jspsych-ado/).

## [0.4.0] - 2026-12-30

Version 0.4 is a new interface and a new engine. There is no compatibility layer: an experiment written for 0.3 keeps
working with `jspsych-ado@0.3`, and moving it to 0.4 means changing the lines below. Data already collected are not
affected.

- A model is now one Stan program that reports `log_lik`, the program you would use to analyze one participant's data.
  It is compiled in the participant's browser by [stanli](https://github.com/seantalts/stanli) 0.47.0. The JavaScript
  copy of the likelihood and prior, the compiled files and the compile server are gone.
- `createADO()` returns an adaptive procedure with the members jsPsych's own staircases have (`level`, `done`,
  `update()`, ...), so the experiment is an ordinary jsPsych timeline with a `loop_function`. It needs jsPsych 8.4 or
  later.
- A participant's first visit loads 3 MB, or 5.5 MB in a private window of Safari (0.4 MB before), and needs Chrome 103, Firefox 100 or Safari 16.4, or later.

```diff
 import { initJsPsych } from "jspsych";
 import htmlButtonResponse from "@jspsych/plugin-html-button-response";
-import { jsPsychADO } from "jspsych-ado";
-import hyperbolic from "jspsych-ado/models/hyperbolic/model.js";
+import { createADO, models } from "jspsych-ado";

 const jsPsych = initJsPsych();

-const ado = jsPsychADO.createController(jsPsych, {
-  model: hyperbolic,
-  design_grid: { t_ss: [0], t_ll: [5, 30, 90], r_ss: [20, 40, 60], r_ll: [80] },
-  n_trials: 42,
+const ado = createADO(jsPsych, {
+  model: models.hyperbolic,
+  designs: { t_ss: 0, t_ll: [5, 30, 90], r_ss: [20, 40, 60], r_ll: 80 },
+  stop: { trials: 42 },
 });

 const trial = {
   type: htmlButtonResponse,
-  stimulus: () => `$${ado.evaluateDesignVariable("r_ss")} now, or $80 later?`,
+  stimulus: () => `$${ado.design.r_ss} now, or $80 later?`,
   choices: ["Sooner", "Later"],
-  on_finish: (data) => ado.recordResponse(data.response),
+  on_finish: (data) => ado.update(data.response),
 };

-jsPsych.run([...ado.createTimeline(trial)]);
+jsPsych.run([ado.preload(), { timeline: [trial], loop_function: () => !ado.done }]);
```

### In the experiment

| 0.3                                                                                             | 0.4                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jsPsychADO.createController(jsPsych, ...)`                                                     | `createADO(jsPsych, ...)`                                                                                                                                                                                                                                      |
| `import hyperbolic from "jspsych-ado/models/hyperbolic/model.js"`                               | `models.hyperbolic`; the others are `weber_dots` and `magnitude_estimation`, which now needs `responses: { min: -5, max: 14 }`. `line_length_discrimination_3ifc` moved to its demo                                                                            |
| `design_grid`                                                                                   | `designs`; a list of designs is also accepted                                                                                                                                                                                                                  |
| `n_trials: 42`, also the default                                                                | `stop: { trials: 42 }`, required                                                                                                                                                                                                                               |
| `stan: { num_chains, num_warmup, num_samples, seed }`                                           | `sampler: { chains, warmup, samples }`, with a warmup of at least 150, and `seed`. The seed used to be 123 for everybody; it is now drawn at random and saved by `ado.toJSON()`                                                                                |
| `stopping: { eig_fraction, consecutive, min_trials, max_trials }`                               | `stop: { trials, sd: { log_k: 0.2, tau: 0.2 }, min_trials }`: stop when the estimates are precise. The information rule is gone, because it stopped everybody after about the same number of trials                                                            |
| `...ado.createTimeline(trial)`                                                                  | `{ timeline: [trial], loop_function: () => !ado.done }`. For a correct progress bar with a fixed number of trials, `repetitions: 42` instead of `loop_function`                                                                                                |
| `ado.createTimeline()` for practice and again for the main task                                 | One `createADO()` for each part, each with its own `preload()`                                                                                                                                                                                                 |
| `ado.preload({ message, error_message, max_load_time })`, optional                              | `ado.preload({ message })`, required before the first adaptive trial                                                                                                                                                                                           |
| `ado.evaluateDesignVariable("r_ss")`, `ado.designVariable("r_ss")`, `ado.getDesign()`           | `ado.design.r_ss`, `() => ado.design.r_ss`, `ado.design`                                                                                                                                                                                                       |
| `ado.recordResponse(y)`                                                                         | `return ado.update(y)`, with the value that `y` has in Stan, in the trial that collects the response (there is no `response_trial_index`)                                                                                                                      |
| Nobody responds: the experiment ends                                                            | `ado.update(null)`: the trial counts but teaches nothing                                                                                                                                                                                                       |
| A fit fails: the experiment ends                                                                | The participant goes on, the trial teaches nothing, and `ado_error` is saved in its row                                                                                                                                                                        |
| `ado.getState().post_mean.k`                                                                    | `ado.estimate().k.mean`                                                                                                                                                                                                                                        |
| Feedback: `ado.getDesign()` is still the design just shown                                      | Feedback: `ado.history.at(-1).design`. After `update()`, `ado.design` is the next one                                                                                                                                                                          |
| `design_strategy: "random"`, `design_seed`                                                      | `strategy: "random"`, `seed`                                                                                                                                                                                                                                   |
| The most informative design comes next, even if it was the one just shown                       | A random one of the most informative designs, and not the one just shown if two others qualify                                                                                                                                                                 |
| `simulate: { participant, rt_ms, respond, seed }`                                               | On the trial: `simulation_options: ado.simulate(participant, respond)`, where `respond(y)` returns what the trial records, with an `rt` if it should not be 500 ms. To repeat a simulated run, call `jsPsych.randomization.setSeed(seed)` before `createADO()` |
| `createTimeline((ctx) => trials)`                                                               | Parameters that are functions, as in any jsPsych timeline                                                                                                                                                                                                      |
| `testlet_size`                                                                                  | Gone. The model is refitted after every response                                                                                                                                                                                                               |
| `debug`, `?debug=1`, `describeDesign`, `response_labels`, `session_id`                          | Gone. `ado.history` holds the run                                                                                                                                                                                                                              |
| `validateModel`, `arange`, `linspace`, `makeStanDataBuilder`, `parseStanPriors`, `prepareModel` | Gone                                                                                                                                                                                                                                                           |

### In the model

| 0.3                                                                                                                       | 0.4                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `model.js` with `params`, `prior`, `designKeys`, `responseSpace`, `responseProb`, `stanData`, `moduleUrl`, `wasmUrl`, ... | The Stan program, and nothing else                                                                                                           |
| `stanCode: "...", compile: { server }`                                                                                    | `model: "..."`                                                                                                                               |
| Stan data: your own names                                                                                                 | `N`, `y`, and one array of length `N` per design variable, by name                                                                           |
| `hyperbolic`: `tau ~ lognormal(0, 1)`                                                                                     | `tau ~ lognormal(-1, 1.5)`, which suits amounts up to about 1,000 instead of 100                                                             |
| `int<lower=1> N`                                                                                                          | `int<lower=0> N`: the first design is chosen before there are any trials                                                                     |
| `responseProb(design, params)` and its variants                                                                           | `log_lik[n]` in the program                                                                                                                  |
| `responseSpace`                                                                                                           | `responses: [0, 1, 2]` or `responses: { min, max }` in `createADO()`. Options still count from 0; Stan adds 1 where it needs to count from 1 |

### In the data

| 0.3                                                                                                                                                                                                                                             | 0.4                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ado_design: { r_ss, t_ll }`                                                                                                                                                                                                                    | One column per design variable: `r_ss`, `t_ll`                                               |
| `trial_number`                                                                                                                                                                                                                                  | `ado_trial`                                                                                  |
| `ado_mutual_info`                                                                                                                                                                                                                               | `ado_information` (the same quantity, in nats)                                               |
| `post_mean_k`, `post_sd_k`, `ado_error`                                                                                                                                                                                                         | Unchanged                                                                                    |
| `choice`                                                                                                                                                                                                                                        | `ado_response`                                                                               |
|                                                                                                                                                                                                                                                 | New: `ado_rhat`, `ado_label`                                                                 |
| `choice_label`, `model_id`, `design_strategy`, `ado_session_id`, `ado_next_design(s)`, `ado_max_mutual_info`, `ado_api_latency_ms`, `ado_realized_information_gain(s)`, `ado_stop_reason`, `ado_post_mean`, `ado_post_sd`, `testlet_index`, ... | Gone. Save the whole run once with `{ type: jsPsychCallFunction, func: () => ado.toJSON() }` |
| `sim_k`, `sim_tau`, ... in a simulated run                                                                                                                                                                                                      | Gone. To save the true values, add `data: { sim_k: 0.02 }` to the trial                      |

## [0.3.0] and older

[The changelog of 0.5.0](https://github.com/jspsych/jspsych-ado/blob/v0.5.0/CHANGELOG.md#031---not-published) still has
their changes.

[0.5.1]: https://github.com/jspsych/jspsych-ado/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/jspsych/jspsych-ado/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/jspsych/jspsych-ado/compare/b07ffe4...v0.4.0
[0.3.0]: https://github.com/jspsych/jspsych-ado/compare/v0.2.0...v0.3.0
