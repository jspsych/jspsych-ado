# Demos

Complete experiments, one page each. They run at `https://jspsych.github.io/jspsych-ado/demos/<name>/`, or at
`/demos/<name>/` on a static server started in the root of the repository (`npx http-server`, `python3 -m http.server`).

| Demo                                                        | Shows                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [`delay_discounting_tutorial`](delay_discounting_tutorial/) | The smallest complete experiment. Start here.                                                                      |
| [`risky_choice`](risky_choice/)                             | How to write your own model, step by step: a Stan program in the page, for choices under risk and ambiguity.       |
| [`delay_discounting`](delay_discounting/)                   | Styled answer cards, keyboard shortcuts, and charts of the estimates at the end.                                   |
| [`byo_model_exponential`](byo_model_exponential/)           | Delay discounting with a model of its own, also written in the page.                                               |
| [`size_discrimination`](size_discrimination/)               | A fixation cross before each adaptive response, a model of its own, and the estimate at the end. Needs a keyboard. |
| [`line_length_discrimination`](line_length_discrimination/) | A choice between three options.                                                                                    |
| [`halberda_dot_comparison`](halberda_dot_comparison/)       | Canvas trials; the model sees correct or incorrect, not the key. Needs a keyboard.                                 |
| [`magnitude_estimation`](magnitude_estimation/)             | A numeric response. Add `?simulate=data-only` for a simulated participant.                                         |

The charts are `delay_discounting/posterior_charts.js`; copy it to watch a run of your own or to end with a summary.
