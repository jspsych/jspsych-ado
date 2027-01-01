// Checked by `npm run check`, never run: a study in TypeScript that uses every option and every property once.
import { initJsPsych } from "jspsych";
import { createADO, models } from "jspsych-ado";

const jsPsych = initJsPsych();
const ado = createADO(jsPsych, {
  model: models.hyperbolic,
  designs: { t_ss: 0, t_ll: [5, 30, 90], r_ss: { min: 20, max: 60, step: 20 }, r_ll: 80 },
  responses: [0, 1],
  stop: { trials: 40 },
});
const trial = {
  stimulus: () => `$${ado.design.r_ss} now, or $${ado.design.r_ll} in ${ado.design.t_ll} days?`,
  simulation_options: ado.simulate({ k: 0.02, tau: 1 }, (y) => ({ response: y })),
  on_finish: (data: { response: number | null }) => ado.update(data.response),
};
jsPsych.run([ado.preload({ message: "One moment" })]);
const next: Promise<{ r_ss: number } | undefined> = trial.on_finish({ response: 1 });
const k: number | undefined = ado.estimate()?.k.mean;
const draws: Float64Array | undefined = ado.draws()?.k;

// The other options, designs as a list, and a property that is not a number. An interface is accepted everywhere.
interface Picture {
  size: number;
  image: string;
}
const list: Picture[] = [{ size: 1, image: "a.png" }];
const pictures = createADO(jsPsych, {
  model: models.weber_dots,
  designs: list,
  responses: { min: 0, max: 5 },
  data: list[0],
  stop: { trials: 40, sd: { w: 0.1 }, min_trials: 15 },
  sampler: { chains: 4 },
  strategy: "random",
  seed: 1,
  label: "pictures",
});
const image: string = pictures.design.image;
pictures.simulate(list[0], () => list[0]);
const grid: Record<string, number[]> = { x: [1, 2] }; // as one that is built in a loop
const x: number = createADO(jsPsych, { model: "", designs: grid, stop: { trials: 4 } }).design.x;

// Next to one of jsPsych's own procedures.
const staircase = jsPsych.adaptive.createStaircase({ start_level: 1 });
const done: boolean = jsPsych.adaptive.createInterleaved([ado, staircase]).done;

// The record of a run, and the same run once more.
const { config, history } = ado.toJSON();
const again = createADO(jsPsych, config);
again.ready().then(() => again.update(history[0].response));
const [{ trial: number, design, information, estimate, error }] = ado.history;
const saved: number[] = [number, design.r_ss, information, estimate.k.sd, estimate.k.rhat];
const reason: string | undefined = error;

// @ts-expect-error a model is required
createADO(jsPsych, { designs: { x: [1] }, stop: { trials: 4 } });
// @ts-expect-error so is a largest number of trials
createADO(jsPsych, { model: "", designs: { x: [1] } });
// @ts-expect-error `sd` alone could stop after two lucky answers
createADO(jsPsych, { model: "", designs: { x: [1] }, stop: { trials: 4, sd: { k: 0.1 } } });
// @ts-expect-error the option is called stop.trials
createADO(jsPsych, { model: "", designs: { x: [1] }, stop: { trials: 4 }, n_trials: 40 });
// @ts-expect-error only "ado" and "random"
createADO(jsPsych, { model: "", designs: { x: [1] }, stop: { trials: 4 }, strategy: "greedy" });
// @ts-expect-error there is no estimate before the first response
ado.estimate().k;
// @ts-expect-error null if the participant did not respond
history[0].response.toFixed();
