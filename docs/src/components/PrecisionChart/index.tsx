import React, { useState } from "react";
import data from "./data.json"; // from scripts/precision.mjs
import styles from "./styles.module.css";

const TRIALS = data.random.length;
// The first adaptive trial that is as precise as all random ones.
const enough = 1 + data.adaptive.findIndex((error) => error <= data.random[TRIALS - 1]);

const x = (trial: number) => 40 + (trial - 1) * (500 / (TRIALS - 1));
const y = (dollars: number) => 250 - dollars * 14.5;
const line = (errors: number[]) =>
  errors
    .map((error, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)} ${y(error).toFixed(1)}`)
    .join("");
const dollars = (value: number) => `$${value.toFixed(2)}`;

/** How far the estimates of simulated participants are off after each question. */
export default function PrecisionChart(): React.ReactElement {
  const [trial, setTrial] = useState<number>();
  const follow = (event: React.PointerEvent<SVGSVGElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const at = 1 + ((((event.clientX - left) / width) * 560 - 40) / 500) * (TRIALS - 1);
    setTrial(Math.min(TRIALS, Math.max(1, Math.round(at))));
  };
  return (
    <figure className={styles.figure}>
      <svg
        className={styles.chart}
        viewBox="0 0 560 288"
        role="img"
        aria-label={`Error of the estimate by number of questions. ${enough} adaptive questions are as precise as ${TRIALS} random ones.`}
        onPointerMove={follow}
        onPointerLeave={() => setTrial(undefined)}
      >
        {[0, 5, 10, 15].map((value) => (
          <g key={value}>
            <line className={styles.grid} x1="40" x2="540" y1={y(value)} y2={y(value)} />
            <text x="32" y={y(value) + 4} textAnchor="end">
              ${value}
            </text>
          </g>
        ))}
        {[1, enough, 20, 30, 40].map((value) => (
          <text key={value} x={x(value)} y="272" textAnchor="middle">
            {value}
          </text>
        ))}
        <path
          className={styles.same}
          d={`M${x(enough)} ${y(data.random[TRIALS - 1])}H${x(TRIALS)}`}
        />
        <path className={styles.random} d={line(data.random)} pathLength="1" />
        <path className={styles.adaptive} d={line(data.adaptive)} pathLength="1" />
        <circle className={styles.end} cx={x(enough)} cy={y(data.adaptive[enough - 1])} r="5.5" />
        <circle
          className={styles.endRandom}
          cx={x(TRIALS)}
          cy={y(data.random[TRIALS - 1])}
          r="5.5"
        />
        <text className={styles.name} x={x(9)} y={y(8)}>
          random questions
        </text>
        <text className={styles.adaptiveName} x={x(6)} y={y(2.2)} textAnchor="middle">
          adaptive questions
        </text>
        {trial && (
          <g className={styles.reading}>
            <line x1={x(trial)} x2={x(trial)} y1={y(15.5)} y2={y(0)} />
            <circle
              className={styles.endRandom}
              cx={x(trial)}
              cy={y(data.random[trial - 1])}
              r="4.5"
            />
            <circle className={styles.end} cx={x(trial)} cy={y(data.adaptive[trial - 1])} r="4.5" />
          </g>
        )}
      </svg>
      <figcaption>
        {trial
          ? `After question ${trial}, the error is ${dollars(data.adaptive[trial - 1])} with adaptive questions and ${dollars(data.random[trial - 1])} with random ones.`
          : "Average error of the estimated value of $80 in a month, after each question."}
      </figcaption>
    </figure>
  );
}
