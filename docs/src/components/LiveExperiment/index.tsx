import React, { useEffect, useRef, useState } from "react";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import type { JsPsych } from "jspsych";
import type * as Package from "../../../../src/index.js";
import ValueChart, { LATER, TIMES, worth } from "./ValueChart";
import type { Answer, Belief, Question } from "./ValueChart";
import styles from "./styles.module.css";

const QUESTIONS = 10;
// The prior of the model: log k is normal around -4.
const START = { phase: "start", belief: [-6.56, -4, -1.44], answers: [] } as State;

type State = {
  phase: "start" | "loading" | "running" | "done" | "failed";
  belief: Belief;
  answers: Answer[];
  next?: Question;
};

/** A real adaptive experiment in the page. jsPsych, the library and its compiler load only when it starts. */
export default function LiveExperiment(): React.ReactElement {
  const stage = useRef<HTMLDivElement>(null);
  const experiment = useRef<JsPsych>(null);
  const [{ phase, belief, answers, next }, setState] = useState(START);
  const library = useBaseUrl("/src/index.js");

  const stop = () => {
    experiment.current?.abortExperiment();
    experiment.current = null;
    stage.current?.replaceChildren();
  };
  useEffect(() => stop, []);

  async function start() {
    stop();
    setState({ ...START, phase: "loading" });
    const [{ initJsPsych }, { default: buttonResponse }, { createADO, models }] = await Promise.all(
      [
        import("jspsych"),
        import("@jspsych/plugin-html-button-response"),
        // The copy that the demos use too, so that the browser loads the compiler once.
        import(/* webpackIgnore: true */ library) as Promise<typeof Package>,
      ],
    );
    if (!stage.current) return;
    const host = stage.current.appendChild(document.createElement("div"));
    const jsPsych = initJsPsych({ display_element: host });
    experiment.current = jsPsych;

    const ado = createADO(jsPsych, {
      model: models.hyperbolic,
      designs: {
        t_ss: 0,
        t_ll: Object.keys(TIMES).map(Number),
        r_ss: Array.from({ length: 38 }, (_, i) => 2 * (i + 2)), // 4 to 78
        r_ll: LATER,
      },
      stop: { trials: QUESTIONS },
    });
    const show = () => {
      if (experiment.current !== jsPsych) return;
      const last = ado.done ? null : ado.design;
      const draws = ado.draws()!.log_k.sort();
      const tenth = draws.length / 10;
      setState({
        phase: ado.done ? "done" : "running",
        belief: ado.trial_count
          ? [draws.at(tenth)!, ado.estimate()!.log_k.mean, draws.at(-tenth)!]
          : START.belief,
        answers: ado.history.map(({ design, response }) => ({
          days: design.t_ll,
          now: design.r_ss,
          waited: response === 1,
        })),
        next: last ? { days: last.t_ll, now: last.r_ss } : undefined,
      });
    };
    const choice = {
      timeline: [
        {
          type: buttonResponse,
          stimulus: "",
          choices: () => [
            `<b>$${ado.design.r_ss}</b> today`,
            `<b>$${ado.design.r_ll}</b> in ${TIMES[ado.design.t_ll]}`,
          ],
          button_html: (text: string) => `<button class="${styles.answer}">${text}</button>`,
          on_load: show,
          on_finish: (data: { response: number }) => ado.update(data.response).then(show),
        },
      ],
      loop_function: () => !ado.done,
    };
    await jsPsych.run([ado.preload({ message: "" }), choice]);
    if (ado.stop_reason === "error") setState({ ...START, phase: "failed" });
  }

  const [most, value, least] = belief.map((log_k) => worth(log_k, 30));
  return (
    <figure className={styles.panel} data-phase={phase}>
      <figcaption>
        <h2 className={styles.title}>What is $80 later worth to you today?</h2>
        <p className={styles.lead}>
          Make {QUESTIONS} choices, as if the money were real. After every answer, your browser
          updates its estimate and picks the next question.
        </p>
      </figcaption>
      <ValueChart belief={belief} answers={answers} next={next} />
      <ul className={styles.legend}>
        <li className={styles.keyValue}>your value, with an 80% range</li>
        <li className={styles.keyWaited}>you waited</li>
        <li className={styles.keyTook}>you did not</li>
      </ul>
      <div className={styles.stage} aria-live="polite">
        {phase === "start" && (
          <button
            type="button"
            className={styles.start}
            onClick={() => start().catch(() => setState({ ...START, phase: "failed" }))}
          >
            Start the experiment
          </button>
        )}
        {phase === "loading" && <p className={styles.wait}>Loading Stan, 3 MB the first time</p>}
        <div ref={stage} hidden={phase !== "running"} />
        {phase === "done" && (
          <div className={styles.result}>
            <p>
              To you, $80 in a month is worth about <b>${Math.round(value)}</b> today, probably
              between ${Math.floor(least)} and ${Math.ceil(most)}.
            </p>
            <button type="button" onClick={start}>
              Start again
            </button>
            <Link to="/getting-started">Build this experiment</Link>
          </div>
        )}
        {phase === "failed" && (
          <p>
            The experiment did not load. Check your connection and reload the page, or try another
            browser.
          </p>
        )}
      </div>
      <p className={styles.note}>
        This is a jsPsych experiment with a Stan model, and it runs in this page. Your answers stay
        in your browser.
      </p>
    </figure>
  );
}
