import React, { type CSSProperties, type ReactNode } from "react";
import clsx from "clsx";
import useBaseUrl from "@docusaurus/useBaseUrl";
import styles from "./styles.module.css";

/** Where a part of a drawing goes when somebody points at the card. */
const to = (transform: string, color: string) => ({
  className: clsx(color, styles.moves),
  style: { "--to": transform } as CSSProperties,
});

type Demo = { name: string; title: string; text: string; keyboard?: boolean; drawing: ReactNode };

export const DEMOS: Demo[] = [
  {
    name: "delay_discounting_tutorial",
    title: "The smallest experiment",
    text: "Six choices between money now and more money later, in one short file. Start here.",
    drawing: (
      <>
        <rect className={styles.outline} x="18" y="36" width="76" height="38" rx="8" />
        <rect className={styles.outline} x="106" y="36" width="76" height="38" rx="8" />
        <rect
          x="18"
          y="36"
          width="76"
          height="38"
          rx="8"
          {...to("translateX(88px)", styles.chosen)}
        />
        <text x="56" y="61">
          $40
        </text>
        <text x="144" y="61">
          $80
        </text>
      </>
    ),
  },
  {
    name: "risky_choice",
    title: "A model of your own",
    text: "$5 for sure, or a lottery? The Stan program is in the page, and comments explain each step.",
    drawing: (
      <>
        <circle className={styles.track} cx="100" cy="55" r="32" />
        <circle cx="100" cy="55" r="32" pathLength="100" {...to("rotate(110deg)", styles.maybe)} />
        <circle cx="100" cy="55" r="32" pathLength="100" {...to("rotate(40deg)", styles.chance)} />
      </>
    ),
  },
  {
    name: "delay_discounting",
    title: "Money now or later",
    text: "Styled answer cards, keyboard shortcuts, and charts of the estimates at the end.",
    drawing: (
      <>
        <path className={styles.wash} d="M20 18C60 34 90 44 180 48V60C110 62 70 74 20 96Z" />
        <path className={styles.line} d="M20 70C40 30 60 74 84 56S130 50 180 54" pathLength="1" />
      </>
    ),
  },
  {
    name: "byo_model_exponential",
    title: "Another discounting model",
    text: "The same kind of choices, with an exponential curve instead of the hyperbolic one.",
    drawing: (
      <>
        <path className={styles.thin} d="M24 20C40 62 80 76 178 82" />
        <path className={styles.line} d="M24 20C52 46 80 90 178 94" pathLength="1" />
      </>
    ),
  },
  {
    name: "size_discrimination",
    title: "Which circle is larger?",
    text: "A fixation cross before each trial, and your Weber fraction at the end.",
    keyboard: true,
    drawing: (
      <>
        <circle cx="66" cy="55" r="20" {...to("scale(1.35)", styles.green)} />
        <circle cx="134" cy="55" r="32" {...to("scale(0.9)", styles.orange)} />
      </>
    ),
  },
  {
    name: "line_length_discrimination",
    title: "Which line is longest?",
    text: "A choice between three options instead of two.",
    drawing: (
      <>
        <path className={styles.line} d="M40 32H140" />
        <path d="M40 55H176" {...to("scaleX(0.79)", styles.line)} />
        <path className={styles.line} d="M40 78H140" />
      </>
    ),
  },
  {
    name: "halberda_dot_comparison",
    title: "Which color has more dots?",
    text: "The dots flash for a fifth of a second. The model learns from correct and incorrect answers.",
    keyboard: true,
    drawing: (
      <>
        {[
          [44, 34, 7],
          [70, 66, 9],
          [104, 28, 6],
          [128, 78, 8],
          [152, 44, 9],
          [92, 88, 5],
          [166, 74, 6],
        ].map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            {...to(`translate(${14 * Math.cos(i * 2)}px, ${14 * Math.sin(i * 2)}px)`, styles.green)}
          />
        ))}
        {[
          [58, 88, 6],
          [88, 48, 8],
          [126, 50, 6],
          [150, 20, 7],
          [34, 62, 5],
        ].map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            {...to(
              `translate(${14 * Math.sin(i * 3)}px, ${14 * Math.cos(i * 3)}px)`,
              styles.orange,
            )}
          />
        ))}
      </>
    ),
  },
  {
    name: "random_dot_motion",
    title: "Which way do the dots move?",
    text: "Your response times count too. The model is the diffusion decision model (DDM).",
    keyboard: true,
    drawing: (
      <>
        <circle className={styles.thin} cx="100" cy="55" r="48" />
        {[
          [66, 48],
          [84, 78],
          [92, 26],
          [104, 58],
          [116, 84],
          [120, 38],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3.5" {...to("translateX(18px)", styles.orange)} />
        ))}
        {[
          [72, 66],
          [80, 34],
          [98, 90],
          [108, 20],
          [128, 62],
          [90, 54],
        ].map(([x, y], i) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="3.5"
            {...to(`translate(${14 * Math.cos(i * 2)}px, ${14 * Math.sin(i * 2)}px)`, styles.green)}
          />
        ))}
      </>
    ),
  },
  {
    name: "magnitude_estimation",
    title: "How large does it feel?",
    text: "You answer with a number, on a slider. The model is Stevens's power law.",
    drawing: (
      <>
        <circle cx="100" cy="44" r="16" {...to("scale(1.9)", styles.green)} />
        <path className={styles.thin} d="M40 94H160" />
        <circle cx="66" cy="94" r="7" {...to("translateX(62px)", styles.orange)} />
      </>
    ),
  },
];

/** The task of a demo. It moves when somebody points at the card or button that it is in. */
export const Drawing = ({ demo }: { demo: Demo }): React.ReactElement => (
  <svg className={styles.drawing} viewBox="0 0 200 110" aria-hidden>
    {demo.drawing}
  </svg>
);

/** Every demo of the repository. */
export default function Demos({
  heading: Heading = "h3",
}: {
  heading?: "h2" | "h3";
}): React.ReactElement {
  const base = useBaseUrl("/demos/");
  return (
    <ul className={styles.demos}>
      {DEMOS.map((demo) => (
        <li key={demo.name} className={styles.demo}>
          <Drawing demo={demo} />
          <Heading>
            <a
              className={styles.start}
              href={`${base}${demo.name}/`}
              target="_blank"
              rel="noopener"
            >
              {demo.title}
            </a>
          </Heading>
          <p>
            {demo.text}
            {demo.keyboard && " Needs a keyboard."}
          </p>
          <a
            className={styles.code}
            href={`https://github.com/jspsych/jspsych-ado/tree/main/demos/${demo.name}`}
            aria-label={`Code for “${demo.title}”`}
          >
            Code
          </a>
        </li>
      ))}
    </ul>
  );
}
