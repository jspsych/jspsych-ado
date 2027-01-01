// Type declarations for jspsych-ado (hand-written: the package is plain JavaScript with no build step).
import type { JsPsych } from "jspsych";

/** The addresses of the Stan programs that ship with the package. */
export declare const models: Record<"hyperbolic" | "weber_dots" | "magnitude_estimation", string>;

/** One design. Numbers, true/false and lists of numbers go to the Stan program; text is only carried along. */
// `any`: otherwise it could not be an interface. `never`: otherwise a dictionary of lists would count as a list of designs.
export type Design = { [name: string]: any; [Symbol.iterator]?: never };

export interface Estimate {
  mean: number;
  sd: number;
  /** Near 1 when the chains agree. */
  rhat: number;
}

/** Numbers in equal steps, for `designs`. */
export interface Range {
  min: number;
  max: number;
  step: number;
}

export interface ADOConfig<D extends Design = Design> {
  /** Stan code, or the address of a .stan file. The program reports `log_lik` for `N` trials. */
  model: string;
  /**
   * Values per design variable (every combination is tried), or a list of designs. Instead of 1, 4, 7, 10 you can write
   * { min: 1, max: 10, step: 3 }.
   */
  designs: { [K in keyof D]: D[K] | readonly D[K][] | Range } | readonly D[];
  /**
   * The values that `y` can take; [0, 1] if omitted. A range is divided into `steps` (100) parts; after the first
   * trials, only the part of it where responses are expected, unless the model learns (it declares `answered`).
   */
  responses?: readonly number[] | { min: number; max: number; steps?: number };
  /** The largest number of trials. With `sd`, stop earlier: when every listed parameter is known this precisely. */
  stop:
    | { trials: number; sd?: undefined }
    | { trials: number; sd: Record<string, number>; min_trials: number };
  /** Further data for the Stan program, such as constants or the parameters of priors. */
  data?: Record<string, any>;
  sampler?: { chains?: number; warmup?: number; samples?: number };
  strategy?: "ado" | "random";
  seed?: number;
  label?: string;
}

export interface Trial<D extends Design = Design> {
  trial: number;
  design: D;
  /** Expected information gain of the design, in nats. */
  information: number;
  /** The value of `y`, or null if the participant did not respond. */
  response: number | null;
  /** Why the fit after this trial failed; the trial then teaches nothing. */
  error?: string;
  estimate: Record<string, Estimate>;
}

export interface ADO<D extends Design = Design> {
  readonly procedure: "ado";
  readonly label?: string;
  /** The design to show on the next trial. */
  readonly design: D;
  /** The same as `design`: the name that all jsPsych adaptive procedures share. */
  readonly level: D;
  readonly done: boolean;
  readonly stop_reason: "trials" | "sd" | "error" | null;
  readonly trial_count: number;
  readonly history: Trial<D>[];
  /** Posterior mean and standard deviation of each parameter; null before the first trial. */
  estimate(): Record<string, Estimate> | null;
  /**
   * The draws behind `estimate()`, all chains one after another; before the first trial, those of the priors; null until
   * the model is ready. The same position in every list is the same draw.
   */
  draws(): Record<string, Float64Array> | null;
  /**
   * Record the response to `design` (null: there was none) and save it with the trial's data. Return this promise from
   * on_finish. It resolves to the next design, or to nothing when the experiment has ended.
   */
  update(response: number | boolean | null | undefined): Promise<D | undefined>;
  /** The same wait as preload(), outside a timeline. Without preload(), simulate() has no effect. */
  ready(): Promise<void>;
  /** A trial that waits for ready() and shows any error in the model. */
  preload(options?: { message?: string }): { type: any };
  /**
   * simulation_options for a participant who follows the model with these parameter values. `respond` turns a value of
   * `y` into the data that the trial records; { response: y } if omitted.
   */
  simulate(
    parameters: Record<string, any>,
    respond?: (y: number) => Record<string, any>,
  ): () => { data?: Record<string, unknown> };
  /** To repeat the run with the same `version`: createADO(jsPsych, saved.config), then the same responses. */
  toJSON(): Pick<ADO<D>, "procedure" | "done" | "stop_reason" | "trial_count" | "history"> & {
    version: string;
    label: string | null;
    estimate: Record<string, Estimate> | null;
    config: ADOConfig<D>;
  };
}

/** Create an adaptive procedure that picks one of the most informative designs for each trial. */
export declare function createADO<D extends Design = Record<string, number>>(
  jsPsych: JsPsych,
  config: ADOConfig<D>,
): ADO<{ [K in keyof D & string]: D[K] extends Range ? number : D[K] }>;
