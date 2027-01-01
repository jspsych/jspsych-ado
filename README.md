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

Save this as `experiment.html` and open it in a browser. [Getting started](https://jspsych.github.io/jspsych-ado/getting-started) explains it step by step, and says what to do [before you collect data](https://jspsych.github.io/jspsych-ado/getting-started#before-you-collect-data).

```html
<!doctype html>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width" />
<script src="https://unpkg.com/jspsych@8.5.0"></script>
<script src="https://unpkg.com/@jspsych/plugin-html-button-response@2.1.0"></script>
<link href="https://unpkg.com/jspsych@8.5.0/css/jspsych.css" rel="stylesheet" />

<script type="module">
  import { createADO, models } from "https://unpkg.com/jspsych-ado@0.5.0/src/index.js";

  const jsPsych = initJsPsych({ on_finish: () => jsPsych.data.displayData("csv") });

  // For each trial, ADO picks one of the most informative of these designs.
  const ado = createADO(jsPsych, {
    model: models.hyperbolic,
    designs: {
      t_ss: 0, // days until the smaller amount (0 is now)
      t_ll: [2, 7, 14, 30, 90, 180, 365], // days until the larger amount
      r_ss: { min: 5, max: 75, step: 5 }, // smaller amount: 5, 10, ..., 75
      r_ll: 80, // larger amount
    },
    stop: { trials: 40 },
  });

  // ado.design is what to show now.
  // ado.update() learns from the response and picks the next design.
  const choice = {
    type: jsPsychHtmlButtonResponse,
    stimulus: () => `$${ado.design.r_ss} now, or $${ado.design.r_ll} in ${ado.design.t_ll} days?`,
    choices: ["Now", "Later"], // the response is 0 or 1, and this model takes 1 as "later"
    on_finish: (data) => ado.update(data.response),
  };

  const adaptive_trials = {
    timeline: [choice],
    loop_function: () => !ado.done,
  };

  // ado.preload() waits until the model is ready.
  jsPsych.run([ado.preload(), adaptive_trials]);
</script>
```

`createADO()` returns an adaptive procedure, used like jsPsych's own [staircases](https://github.com/jspsych/jsPsych/blob/main/docs/reference/jspsych-adaptive.md). Three rules:

1. **Put `ado.preload()` before the first adaptive trial.** It waits until the model is ready, and stops with a message if the program does not compile or contradicts itself. It cannot know whether the formula is the one you meant. Loading starts at `createADO()`, so instructions before `ado.preload()` hide the wait.
2. **Return `ado.update()` from the `on_finish` of the trial that collects the response**, so that jsPsych waits for the next design. Without `return`, the experiment ends at the first adaptive trial; without `ado.update()`, the same design comes again and again.
3. **Read `ado.design` inside a function**, as `stimulus` does above. After `update()` it is already the next design, so feedback about the last answer uses `ado.history.at(-1).design`.

## `createADO(jsPsych, config)`

The [reference](https://jspsych.github.io/jspsych-ado/reference/create-ado) has examples and more details.

| Option      | Default                                    |                                                                                                                                                                                                                                                                                                                               |
| ----------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`     | _required_                                 | Stan code, or the address of a `.stan` file: `models` has the built-in ones, and `"my_model.stan"` is a file next to your page (which a page opened by double-clicking cannot read).                                                                                                                                          |
| `designs`   | _required_                                 | `{ name: values, ... }` for every combination or, if values belong together, a list: `[{ size: 20, image: "a.png" }, ...]`. The values are a list, or a range: `{ min: 5, max: 75, step: 5 }`. Numbers, and lists of numbers that are equally long, go to the model; text is only carried along. More designs, fewer repeats. |
| `stop`      | _required_                                 | `{ trials: 40 }`, or `{ trials: 40, sd: { log_k: 0.2, tau: 0.2 }, min_trials: 15 }` to stop earlier, [when the estimates are precise](https://jspsych.github.io/jspsych-ado/guides/recipes#stop-when-the-estimates-are-precise).                                                                                              |
| `responses` | `[0, 1]`                                   | The values that the response, `y` in Stan, can take: a list, or a range `{ min, max, steps: 100 }` for any number.                                                                                                                                                                                                            |
| `data`      |                                            | More data for the Stan program, such as the parameters of its priors.                                                                                                                                                                                                                                                         |
| `strategy`  | `"ado"`                                    | `"random"` picks designs at random, as a comparison condition.                                                                                                                                                                                                                                                                |
| `sampler`   | `{ chains: 2, warmup: 500, samples: 500 }` | How Stan samples. The warmup must be at least 150.                                                                                                                                                                                                                                                                            |
| `seed`      | random                                     | The same seed and responses give the same designs.                                                                                                                                                                                                                                                                            |
| `label`     |                                            | A name for this procedure in the data.                                                                                                                                                                                                                                                                                        |

| Member                          |                                                                                                                                                                                                                                                                             |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design`                        | What to show next: [one of the most informative designs](https://jspsych.github.io/jspsych-ado/guides/how-it-works#3-one-of-the-best-questions-is-asked-next), and not the one just shown if two others are about as good. Also called `level`, as in jsPsych's staircases. |
| `update(response)`              | Records the response and chooses the next design. `true` and `false` count as 1 and 0. `null` means that nobody responded: the trial counts but teaches nothing. Never calculate with it: `null + 1` is 1, an answer.                                                       |
| `done`, `stop_reason`           | Whether to stop, and why: `"trials"`, `"sd"` or `"error"`.                                                                                                                                                                                                                  |
| `estimate()`                    | `{ k: { mean, sd, rhat }, ... }`, or `null` before the first trial.                                                                                                                                                                                                         |
| `draws()`                       | The values that Stan drew for `estimate()`, for charts and calculations of your own: a `Float64Array` for each name. Values at the same position belong together. Before the first trial they are from the priors, and `null` until the model is ready.                     |
| `history`, `trial_count`        | One `{ trial, design, information, response, estimate }` per trial, with an `error` if the fit failed.                                                                                                                                                                      |
| `preload({ message })`          | The trial that waits for the model and shows `message` meanwhile. `await ado.ready()` is the same wait outside a timeline, but `simulate()` needs `preload()`.                                                                                                              |
| `simulate(parameters, respond)` | A simulated participant; see [Recipes](#recipes). `respond` turns `y` into what the trial records, such as `(y) => ({ rt: y })`.                                                                                                                                            |
| `toJSON()`                      | The whole run, to save or to repeat.                                                                                                                                                                                                                                        |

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
  real<lower=0> k;                     // how fast money loses its value with time
  real<lower=0> tau;                   // consistency of the choices
}
transformed parameters {
  vector[N] log_lik;                   // log probability of each response
  for (n in 1:N) {
    real value = amount[n] / (1 + k * delay[n]);  // what the later amount is worth now
    real log_odds = tau * (value - 10);           // of choosing it
    log_lik[n] = bernoulli_logit_lpmf(y[n] | log_odds);
  }
}
model {
  k ~ lognormal(-4, 2);
  tau ~ lognormal(-1, 1.5);
  target += sum(log_lik);
}
```

After each response the program is fitted to the trials so far. Then it gives the probability of every response to every design, which shows how much each design can teach.

- `N`, `y` and `log_lik` always have these names. The design variables have the names that you use in `designs`.
- Every parameter needs a prior, because the first design is chosen from the priors alone.
- `log_lik[n]` depends on trial `n` and the parameters only, so no `mean(delay)`. There is a way for [models that learn from trial to trial](https://jspsych.github.io/jspsych-ado/guides/writing-a-model#models-that-learn).
- Every response needs some probability, for example with a lapse rate: after an impossible one, the fit fails.
- A response is always one number. The guide shows what `y` is for [ratings, counts and keys](https://jspsych.github.io/jspsych-ado/guides/writing-a-model#responses-other-than-yes-or-no), and how a choice and its response time become [one number](https://jspsych.github.io/jspsych-ado/guides/response-times).
- Read the browser's console while you try the study. The warnings of the Stan compiler are there.

[Writing a model](https://jspsych.github.io/jspsych-ado/guides/writing-a-model) builds a program step by step, and lists [mistakes that are easy to make](https://jspsych.github.io/jspsych-ado/guides/writing-a-model#mistakes-that-are-easy-to-make). The demo [`risky_choice`](https://github.com/jspsych/jspsych-ado/blob/main/demos/risky_choice/index.html) is the finished experiment.

## Recipes

**Try the study before anybody takes part.** In jsPsych's [simulation mode](https://www.jspsych.org/latest/overview/simulation/), the computer answers instead of a person. Add `simulation_options: ado.simulate({ k: 0.02, tau: 0.1 })` to the trial that collects the response, and write `jsPsych.simulate` instead of `jsPsych.run`. The simulated participant follows the model with these parameters, so you also see whether [the estimates come out right](https://jspsych.github.io/jspsych-ado/guides/recipes#try-the-study-with-simulated-participants).

**Find the right designs for your priors.** In `designs`, start with values from surely too low to surely too high, such as delays from 6 hours to 20 years, each about twice the one before. Add this below `createADO()`, and open your page with `?simulate=1` at the end of its address ([example](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/?simulate=1)):

```js
// For you, not for participants.
if (jsPsych.data.getURLVariable("simulate")) {
  const study = await import("https://unpkg.com/jspsych-ado@0.5.0/demos/simulated_study.js");
  await study.simulatedStudy(jsPsych, ado);
}
```

Instead of the experiment, 40 simulated participants take part, with parameters from the whole range of your priors. The page shows which designs are chosen for whom, so you see which values you need. It also shows how far the estimates are off after more and more trials, and whether the sampler works. The guide says [what to do with it](https://jspsych.github.io/jspsych-ado/guides/recipes#find-the-right-designs-for-your-priors).

**See what each answer teaches the model.** Add this below `createADO()`, and open your page with `?dots=1` at the end of its address ([example](https://jspsych.github.io/jspsych-ado/demos/delay_discounting/?dots=1)):

```js
// For you, not for participants.
if (jsPsych.data.getURLVariable("dots")) {
  const view = await import("https://unpkg.com/jspsych-ado@0.5.0/demos/posterior_dots.js");
  view.posteriorDots(ado);
}
```

Below the experiment, 100 dots for each parameter show where its value probably is. The first piles are the priors, and each answer moves some of the dots. Answer as one participant would, and check that `y` is the right value for your answer and that the dots move the right way: in the quick start, `k` gets smaller after "Later". The guide says [what else to check](https://jspsych.github.io/jspsych-ado/guides/recipes#see-what-each-answer-teaches-the-model). Participants see nothing of this unless you send them an address with `dots`.

**More recipes**, each with its code:

- [Stop when the estimates are precise](https://jspsych.github.io/jspsych-ado/guides/recipes#stop-when-the-estimates-are-precise)
- [Show feedback about the last answer](https://jspsych.github.io/jspsych-ado/guides/recipes#show-feedback-about-the-last-answer), or [a fixation cross first](https://jspsych.github.io/jspsych-ado/guides/recipes#show-a-fixation-cross-first)
- [Use the keyboard](https://jspsych.github.io/jspsych-ado/guides/recipes#use-the-keyboard), [score answers as correct or incorrect](https://jspsych.github.io/jspsych-ado/guides/recipes#score-answers-as-correct-or-incorrect), and [allow for missing responses](https://jspsych.github.io/jspsych-ado/guides/recipes#allow-for-missing-responses)
- [Model response times](https://jspsych.github.io/jspsych-ado/guides/recipes#model-response-times) (a time limit biases the estimates, unless the model knows it), or [use the position of a click](https://jspsych.github.io/jspsych-ado/guides/recipes#use-the-position-of-a-click)
- [Add practice trials](https://jspsych.github.io/jspsych-ado/guides/recipes#add-practice-trials), or [show a progress bar](https://jspsych.github.io/jspsych-ado/guides/recipes#show-a-progress-bar)
- [Compare with random questions](https://jspsych.github.io/jspsych-ado/guides/recipes#compare-with-random-questions), or [mix two procedures](https://jspsych.github.io/jspsych-ado/guides/recipes#mix-two-procedures)
- [Save the whole run](https://jspsych.github.io/jspsych-ado/guides/recipes#save-the-whole-run), to repeat it or to continue it later

## Browsers and hosting

- Chrome 103, Firefox 100 and Safari 16.4 or later, with jsPsych 8.4 or later.
- The first visit loads 3 MB, and the model is ready after about 3 seconds at 25 Mbit/s. Later visits take less than one.
- On a laptop, `update()` adds 0.02 to 0.1 seconds to the gap between trials with up to 500 designs and two responses. A range as `responses` takes [longer](https://jspsych.github.io/jspsych-ado/guides/browsers-and-hosting#how-long-it-takes).
- Keep the full address of `src/index.js`, with the version, when you load the package from a CDN.
- With a bundler: `npm install jspsych-ado`, then `import { createADO } from "jspsych-ado"`. Vite (from version 8), webpack and jspsych-builder (with jsPsych 8) work.

[Browsers and hosting](https://jspsych.github.io/jspsych-ado/guides/browsers-and-hosting) has the details, also for older versions of Vite, esbuild and Rollup, JATOS, and sites with a Content-Security-Policy.

Complete experiments are in [`demos/`](demos/). Coming from version 0.3? The [changelog](CHANGELOG.md) shows what replaces what.

## License

MIT; to cite the package, see [CITATION.cff](CITATION.cff). It contains [stanli](https://github.com/seantalts/stanli), a Stan compiler and sampler for the browser; see [its licenses](core/stanli/THIRD_PARTY_LICENSES.md).
