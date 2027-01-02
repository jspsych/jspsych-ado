# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
While the package is pre-1.0, minor versions may include breaking changes.

## Unreleased

In the next version on npm:

- Fixed: the message of `createADO()` without options did not say what is missing.
- With esbuild or Rollup, copy the files of the engine next to your bundle again.

Only in the demos. They are not in the npm package, and the website already has the new versions:

- Fixed in `delay_discounting` and `line_length_discrimination`: on a touch screen, the next question arrived with an
  option that looked chosen.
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
| `debug`, `?debug=1`, `describeDesign`, `response_labels`, `session_id`                          | Gone. `ado.history` holds the run; `demos/delay_discounting/posterior_charts.js` draws it                                                                                                                                                                      |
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

## [0.3.1] - not published

These fixes were never released: `jspsych-ado@0.3` installs 0.3.0, which does not have them.

### Fixed

- **A failure during an adaptive trial now shows its message instead of a blank page.**
  Errors in `on_finish` (including an invalid or missing `recordResponse`), a failed
  posterior update, and a failed start were rethrown after aborting, so `jsPsych.run()`
  rejected before jsPsych could render the message or call the experiment's `on_finish`,
  where data is often saved. These failures no longer reject `jsPsych.run()`: the run ends,
  `on_finish` receives the data, and the failing row carries `ado_event: "error"` and
  `ado_error`. This now covers every trial in an adaptive step, such as a feedback screen.
- `n_trials` must be a positive integer. Values such as `"10"`, `10.5`, or `0` silently
  built an adaptive timeline with no trials; they now throw from `createTimeline`.
- `testlet_size > 1` with a continuous model under `design_strategy: "ado"` throws from
  `createTimeline` instead of aborting once the participant reaches the task.
- The removed `controller` option throws when passed to `createTimeline`, as it already did
  for `createController`.

## [0.3.0] - 2026-09-07

### Changed — controller-first authoring API (#135)

**Breaking.** The registry API is replaced by a controller API that makes the
participant-facing task ordinary jsPsych code (proposed in #135, prototyped in #136):

```js
const ado = jsPsychADO.createController(jsPsych, { model, design_grid, stan });
const trial = {
  type: jsPsychHtmlButtonResponse,
  stimulus: () => `${ado.evaluateDesignVariable("r_ss")} now or ...?`,
  choices: ["Sooner", "Later"],
  on_finish: (data) => ado.recordResponse(data.response),
};
jsPsych.run([intro, ...ado.createTimeline(trial), end]);
```

- **Removed:** model-level run-policy fields — `ModelPackage` no longer carries
  `stan`, `n_trials`, `testlet_size`, or `stopping`, and `createTimeline` no longer
  reads them as fallbacks; `validateModel` now rejects them (like task-owned
  fields). Run policy lives on `createController` config / per-timeline options:
  the same statistical model serves a 6-trial tutorial and a 42-trial study.
  Also removed: `registerTask`, `registerModel`, `registerModelPackage`, `validateTask`,
  `prepareModels`, the task/model registries, the `createTimeline(jsPsych, { task, model })`
  form, the packaged `src/tasks/*` (task code now lives with each demo), the
  `demos/_shared/experiment_shell.js` URL runner (`strategy=` becomes the
  `design_strategy` option), and the response-trial factories
  (`htmlButtonChoice`/`canvasFrame`/`canvasResponse`/`canvasSliderChoice` — user code
  authors its own trials).
- **Added:** `createController` (design accessors `evaluateDesignVariable` /
  `designVariable` / `getDesign`, live `getState`, validated `recordResponse`,
  and `ado.createTimeline(trialOrTrials, options)` accepting one trial, a
  fixation→stimulus→response array, or a trial factory); `prepareModel(spec,
{ compileServer })` replaces `prepareModels` for the compile-from-source
  prototyping path; a `simulate` option re-homes the old `?simulate=` synthetic
  participant (drawing from the model likelihood, incl. continuous
  `responseSampler`); library-owned `?debug=1` handling with an end-of-run
  posterior debrief overlay.
- **Scheduling:** no more injected `call-function` trials — the controller update is
  composed into the response trial's async `on_finish`, which jsPsych 8 awaits, so the
  next trial cannot render before the next design is ready. The design queue advances
  at the end of each adaptive step (jsPsych 8 resolves dynamic parameters before
  `on_start`, so testlet batches stay consistent between what is rendered and what is
  recorded). Controller `start()` is now synchronous: the Stan worker loads in the
  background and the first `update()` awaits it.
- **Requires jsPsych ≥ 8** (peer dependency was `>=7`; `createController` also
  rejects a jsPsych 7 instance at runtime, since script-tag pages never see peer
  dependencies). The response-plugin peer dependencies are dropped entirely.
  Data rows keep the same `post_mean_*` / `ado_*` schema, except that each
  choice row now carries the posterior that resulted from it, the separate
  `ado_event: "start"`/`"update"` rows are gone (update fields land on the
  choice rows), and the `choice_raw` column is removed — under the new API the
  plugin's raw response already stays on `data.response`, and `choice` is the
  user-recorded model outcome, so `choice_raw` had become a misleading
  duplicate of `choice`.

### Added

- Compile-from-source models as a preload step (#137): a model may supply
  `stanCode` instead of committed `moduleUrl`/`wasmUrl` artifacts. The prior is
  derived from the Stan source, compilation kicks off eagerly at
  `createController` against a compile server (`compile: { server, authToken }`,
  defaulting to the public stan-playground server), and `ado.preload()` — a
  jsPsychPreload-style gate trial — shows a message until `ado.ready()` resolves,
  rendering the compiler's error message and aborting if compilation fails. The
  preload trial is optional: without it the first posterior update awaits
  readiness. `ado.ready()` / `ado.preload()` resolve only once the model is fully
  **loadable** — the Stan worker has imported the compiled module and instantiated
  its wasm (for committed models too, not just compiled ones) — so a green preload
  certifies the run can actually proceed. Committed artifacts remain the
  production/reproducibility path; see `demos/byo_model_exponential/from_source.html`
  and the compile-server CORS notes in #137.
- TypeScript declarations for the public `jsPsychADO` façade (`src/index.d.ts`, surfaced
  via the `types` field and the `.` export's `types` condition), so consumers get editor
  IntelliSense and type-checking without the library taking on a TypeScript build. The
  declarations are hand-written and type-checked in CI (`npm run typecheck`); deep imports
  (`jspsych-ado/models/*`) remain untyped.
- Continuous-response support: a model can declare `responseSpace: { type: "continuous" }`
  and supply a response density (plus moments/entropy/sampler); the engine scores designs by
  density-quadrature expected information gain. Ships the `magnitude_estimation` model
  package (Stevens' power law) with its canvas-slider task code in
  `demos/magnitude_estimation/` (#114).

### Changed

- Raised the minimum Node to `>=20` (was `>=18`); CI now runs the unit suite + recovery
  tests on a 20.x/22.x matrix instead of only Node 22.
- `validateModel` no longer warns about a missing `wasmUrl` when it is explicitly
  `null`: that is the opt-out for server-hosted artifacts (whose `main.js` fetches its
  sibling wasm), and `prepareModel` sets it, so the documented
  `prepareModel(...)` → `createController(...)` workflow is warning-free.
- Test tiers are named by what they check: `npm run test:wasm` runs
  all real-WASM recovery/parity tests under `tests/wasm/`; the browser tests live at
  `tests/browser/<demo>.mjs`.
- Narrowed the package `exports` to the supported public surface: the façade (`.`),
  `./models/*`, and `./package.json`. The `./ado/*`, `./controllers/*`, and
  `./core/tinystan/*` subpaths are no longer importable — they were internal
  engine, controller, and vendored-runtime files, never a supported public API
  (resolves #86); the transient `./tasks/*` subpath was removed with the task
  layer (see the controller-API entry above). Internal relative imports inside
  the package are unaffected.
- Renamed the package source directory `jspsych-ado/` to `src/` (idiomatic
  single-package layout). The public `exports` keys are unchanged, so consumer
  deep-imports (`jspsych-ado/models/*`) still resolve.
- The demo-only experiment shell moved out of the published package (and was
  subsequently removed entirely with the controller API — see above); the package
  ships only the library.

### Removed

- The legacy `ado=stan|mock|random` URL alias (and `allow_legacy_ado`) on the demo
  pages. (The `controller=`/`strategy=` URL parameters that replaced it were
  themselves removed later in this cycle with the demo URL runner — `strategy=` became
  the `design_strategy` option and `controller=` went with the mock controller.)
- `jspsych-ado/models/compile_stan_model.js` (`compileStanModel`) — an unreferenced
  pre-controller-API helper superseded by `prepareModel(spec, { compileServer })`,
  which compiles a Stan-source model to a usable package the same way.
- Redundant named exports from the shipped model files (`jspsych-ado/models/*/model.js`).
  A model's public interface is its **default export** (the model package object): the
  likelihood, `stanData`/`buildData`, and simulation hooks are already fields on it, so
  the duplicate named exports (`responseProb`, `responseProbs`, `stanData`, `buildData`,
  `responseDensity*`, `responseMoments`, `conditionalEntropy`, `responseSampler`,
  `subjectiveValues`, `simulationData`) and the default-alias named exports
  (`lineLengthDiscriminationModel`, `magnitudeEstimationModel`) were removed. Access
  them as `model.responseProb` etc. Standalone math helpers (`logistic`, `normalCdf`,
  `softmax`, `normalPdf`, …) remain named exports.
- `stanUrl` as a model source. A source model is inline `stanCode`; fetch a `.stan` file
  yourself (`await (await fetch(url)).text()`) before calling `prepareModel`.
- `toStanData(rows)` — `buildData(trials)` is the one hand-written escape hatch over a
  declarative `stanData` map.
- The `subjectiveValues` simulation hook: `simulationData(design, params, probs, response)`
  is the one audit hook and returns fully-named `sim_*` fields (the shipped models now
  return `sim_v_ss`/`sim_v_ll` and `sim_n_large`/`sim_n_small` from it — the recorded
  columns are unchanged).
- `labelsToConfig` and `buildModelAdapter` from the package entry (test-only
  conveniences); `posterior_display.upper_bound` (no model used it); the console ASCII
  posterior histograms in the `?debug=1` log (the tables and on-page charts remain).
- The mock controller (`controller: "mock"`) and, with it, the `controller` option on
  `createController` / `createTimeline` and the `controller_mode` data column (always
  `"stan"` once the mock is gone; `design_strategy` still records `"ado"` | `"random"`).
  For fast UI iteration shrink the sampler instead
  (`stan: { num_warmup: 50, num_samples: 50 }`); the unit tests drive the real controller
  through a fake Worker. Passing `controller` now throws with that guidance.
- The `ado_mode` data column: it duplicated `controller_mode` + `design_strategy`, which
  were recorded on the same row. `validateModel`'s optional `{ sampleDesign, sampleDraw }`
  probe (the design-grid validation already probes the likelihood). The hand-written
  `responseProbs` on the binary model packages: the engine derives `[1 - p, p]` from
  `responseProb` itself.

### Internal

- Source-model validation is unified behind one `validateSourceSpec` seam shared by
  `validateModel` and `prepareModel` (exactly one of `moduleUrl` | `stanCode`, no
  `wasmUrl` on a source spec, URL objects rejected with a pointer to `.href`).
- `prepareModel` verifies the compiled artifact downloads before returning, and no
  longer memoizes compiles per page (the compile server is content-addressed).
- Eager source compilation now starts only after model/grid validation, so an invalid
  configuration never sends Stan source to the compile server.
- The Stan Web Worker is now owned by the controller **handle** — one shared,
  lazily-loaded worker created on first `ready()`/`preload()`/timeline — rather than
  one per timeline. `createController` stays worker-free until readiness is awaited,
  and a handle's practice→main timelines reuse the same worker (inited once).
- Restructured large modules into cohesive units with unchanged public behavior:
  `ado_timeline.js` → `ado/debug/{ado_trial_log,charts}.js`; `index.js` →
  `src/validation.js` (model validation + the engine adapter) +
  `models/stan_source.js` + `ado/response_labels.js`; the Stan controller's Web Worker
  transport → `controllers/stan_worker_client.js`.
- The debug UI (per-trial logs, live posterior/EIG charts, the debrief overlay) is now
  **dynamically imported** by the timeline only when debug is enabled. A production
  bundler splits it into a separate chunk that participants running without `?debug`
  never download; behavior with debug on is unchanged. One inline-SVG line-chart
  renderer (`ado/debug/charts.js`) now draws both the posterior trajectories and the
  information-gain trace.
- The ten browser tests share one runner (`tests/browser/demo_helpers.mjs`
  `runBrowserTest`) for the server/browser/diagnostics scaffold.

## [0.2.0] - 2026-06-18

### Added

- Adaptive early stopping: a `stopping` config (`eig_fraction` / `min_trials` /
  `max_trials` / `consecutive`) stops the run once the best available next design's
  expected information gain falls below a fraction of the maximum achievable EIG
  (`ln(K)` nats). Recorded per row as `ado_should_stop` / `ado_stop_reason` (#21).
- Declarative `stanData` map on a model adapter, replacing hand-written
  `buildData` for the common case (#81).
- Shared design-grid helpers `arange` / `linspace`, re-exported from the façade (#88).
- Demos restructured to teach the package: "drop-in" examples plus
  bring-your-own-task and bring-your-own-model demos (the latter authors its model
  in-folder), and a `demos/README` guide covering the `tasks/`-vs-`demos/`
  distinction and a plain-jsPsych-vs-ADO contrast (#106, #68, #43).

### Changed

- Demos load jsPsych and its plugins from a pinned CDN; the `experiments/` folder
  was renamed to `demos/` (#90, #98).
- Documentation accuracy passes on the README (#99).

### Removed

- **Quest+ / jsQuestPlus** removed from the mainline package and demos; the
  supported runtime controllers are now `stan`, `stan` with `strategy=random`, and
  `mock` (#103).

### Internal

- Test hardening: controller/timeline failure-path coverage, a JS-vs-compiled-Stan
  likelihood-parity check (+ fixed-seed determinism), and real-WASM recovery checks
  for the 3-parameter categorical model and the exponential demo model (#104, #87, #89).
- Release engineering: committed `package-lock.json` (CI uses `npm ci`), `engines.node`,
  this `CHANGELOG`, and a tag-triggered, fully-gated `npm publish --provenance` workflow.

## [0.1.1] - 2026-06-18

### Fixed

- Expose `"./package.json"` in the package `exports` so tooling/consumers that read
  the manifest (e.g. `require("jspsych-ado/package.json")`) resolve it. No runtime or
  API changes from 0.1.0.

## [0.1.0] - 2026-06-18

First npm release — in-browser adaptive design optimization for jsPsych (Stan
compiled to WebAssembly in a Web Worker, mutual-information design selection, no
server and no Python).

### Added

- Model/task split: `registerTask` + `registerModelPackage` + `createTimeline`,
  proven across delay discounting (binary), Halberda dots (binary correctness), and
  3IFC line length (3-way categorical).
- Bundler-safe committed WASM (Vite + webpack), guarded by a test with real bundlers in CI (#57).
- jsPsych plugins injected via config (optional peer dependencies), with a UMD-global
  fallback for static pages.
- Per-task CSS, committed compiled models, and the vendored tinystan sampler.

[0.5.0]: https://github.com/jspsych/jspsych-ado/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/jspsych/jspsych-ado/compare/b07ffe4...v0.4.0
[0.3.1]: https://github.com/jspsych/jspsych-ado/compare/v0.3.0...b07ffe4
[0.3.0]: https://github.com/jspsych/jspsych-ado/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/jspsych/jspsych-ado/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/jspsych/jspsych-ado/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/jspsych/jspsych-ado/releases/tag/v0.1.0
