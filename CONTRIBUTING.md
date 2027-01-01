# Contributing to jspsych-ado

First off, thank you for taking the time to contribute. Contributions from users and developers help make browser-based adaptive experiments easier to build, test, and reuse.

All types of contributions are welcome: from reporting bugs and improving documentation to adding examples, tests, tasks, models, or improvements to the adaptive engine.

## How Can I Contribute?

### Reporting Bugs

Before creating a bug report, please check the [Issues](https://github.com/jspsych/jspsych-ado/issues) tab to see if the problem has already been reported.

When filing an issue, please include:

- The package version or commit you are using.
- A minimal example or set of steps that reproduces the problem.
- Any error message, console output, or failed test output, if applicable.

### Suggesting Enhancements

If you have an idea for a new feature, such as a new model, option, or demo:

1. Open an issue to discuss it first.
2. Provide a clear description of the use case and how it would benefit the package.

### Pull Requests (PRs)

1. **Fork** the repository and create your branch from `main`.
2. **Install dependencies**: Run `npm install`. On Windows, clone the repository in WSL and work there.
3. **Implement changes**: Ensure your code follows the existing style.
4. **Add tests**: If you add or change behavior, add or update the relevant tests.
5. **Run the checks**: `npm run check` runs everything that a pull request and a release must pass. It takes a minute or two, and loads jsPsych from a CDN.
6. **Submit**: Open a PR with a concise title and a description of your changes.

## Project structure

- `src/index.js`: `createADO()`, the procedure an experiment uses, and `models`.
- `src/config.js`: checks the options of `createADO()`.
- `src/stan.js`: compiles and samples Stan programs with stanli.
- `src/information.js`: the expected information of each design, from the `log_lik` that the Stan program reports.
- `src/preload.js`: the trial that waits for the model.
- `src/models/*.stan`: the models that ship with the package.
- `core/stanli/`: a copy of [stanli](https://github.com/seantalts/stanli), the Stan compiler and sampler.
- `demos/`: complete experiments. They are also tests: each one is run in a browser by `npm test`.
- `docs/`: [the website](https://jspsych.github.io/jspsych-ado/), made with Docusaurus. `cd docs && npm install && npm start`
  shows it on your computer, and a push to `main` publishes it. It takes the quick start, the changelog, the models and
  the demos from the files of this repository. After a change of `hyperbolic.stan` or of the expected information, run
  both scripts in `docs/scripts/`: `precision.mjs` writes the chart on the first page, and `check-session.mjs` compares
  the figures of "How it works" with the library.

There is no build step. The files in `src/` are the files that are published, so that a page can load them directly.

### Adding a task or a demo

A task is not a part of the package: it is an ordinary jsPsych timeline, so a new one comes as a demo.

1. Write `demos/<name>/index.html`, one page that imports `../../src/index.js`. Take a model from `models`, or write
   it in the page as `risky_choice` does, so that one file is enough to copy. A model belongs in the package only if other
   tasks can use it.
2. People read the demos to learn and to copy. So write one named object for each screen, in the order of the session,
   with plain lists and `if`, and leave out what the task does not need.
3. Add a row to `demos/README.md`, and a card to `docs/src/components/Demos/index.tsx`.
4. Run `npm test`. It opens every demo in a browser and lets jsPsych's simulation answer it. For yours alone:
   `node --test --test-name-pattern="<name>" tests/browser.test.mjs`

### Adding a model

1. Write `src/models/<name>.stan`. [Writing a model](https://jspsych.github.io/jspsych-ado/guides/writing-a-model)
   describes what the program receives and must report.
2. Add its address to `models` in `src/index.js`, its name to `src/index.d.ts`, and a row to the README's table.
3. Add the file's path, `src/models/<name>.stan`, to `tests/reference.json`, with numbers from another
   implementation, such as CmdStan:
   - `truth`: a value for each parameter.
   - `trials`: 40 trials `{ design, response }` of a simulated participant with these values.
   - `posterior`: for the first `0`, `10` and `40` trials, the 10%, 50% and 90% quantiles of each parameter, each as
     `[value, Monte Carlo error]`. In R, `quantile2()` and `mcse_quantile()` of the posterior package give both.
   - `predictions`: a few trials `{ design, response, probability }`: how likely the response is at `truth` (for a number,
     its probability density). If the model learns, each of these trials comes after the ones above it, as in a session.
4. Use the model in a demo, as described above: only that tests its address in `models`.

### Updating stanli

`core/stanli` is a published release plus `jspsych-ado.patch`. The patch lets a page load the files from another address,
evaluates the program for other data at every posterior draw, as CmdStan's `generate_quantities` does, and lets a chain
begin at the most probable of some given values.
`index.mjs` is saved as `index.js`, because some servers send `.mjs` files with a type that browsers refuse.
Never edit the copy by hand; `npm run check` compares it with the release.

```bash
npm install --save-dev --save-exact @seantalts/stanli@<version>
node scripts/stanli.mjs --write   # if the patch no longer applies, redo it by hand
npm test                          # posteriors must still match tests/reference.json
```

Change the version in `THIRD_PARTY_LICENSES.md`, and its list if the release has other components. Estimates for the same
seed may change slightly, so name the new version in the changelog too.

## Code of Conduct

This project adheres to the [Contributor Covenant](CODE_OF_CONDUCT.md). By participating, you are expected to uphold it, maintaining a respectful, inclusive, and professional environment.
