import React, { useState } from "react";
import styles from "./styles.module.css";

const K = 8; // sensitivity: the drift rate is K * coherence
const T0 = 0.4; // nondecision time, in seconds
const COHERENCES = [0.032, 0.064, 0.128, 0.256, 0.512]; // as in the demo
const END = 2.5; // of the time axis
const STEP = 0.01;
const STEPS = Math.round((END - T0) / STEP);

const x = (seconds: number) => 10 + 232 * seconds;
const y = (evidence: number) => 141 - 70 * evidence; // the middle between the boundaries is 0
const percent = (share: number) => `${+(100 * share).toFixed(1)}%`;

/** The noise of ten decisions. It stays the same, so the paths bend when the reader moves a slider. */
const NOISE = (() => {
  let seed = 602; // ten typical decisions, at every position of the sliders
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  return Array.from({ length: 10 }, () =>
    Array.from({ length: STEPS }, () => Math.sqrt(STEP) * normal()),
  );
})();

/** The evidence of one decision after each step, until it reaches a boundary. */
function decide(noise: number[], a: number, drift: number) {
  const evidence = [0];
  for (const change of noise) {
    if (Math.abs(evidence.at(-1)!) >= a / 2) break;
    evidence.push(Math.max(-a / 2, Math.min(a / 2, evidence.at(-1)! + drift * STEP + change)));
  }
  return evidence;
}

/** The density of the decision time without drift, for both boundaries together (Ratcliff, 1978). */
function density(t: number, a: number) {
  let sum = 0;
  for (let i = 1, sign = 1; i < 120; i += 2, sign = -sign)
    sum += sign * i * Math.exp(-(((i * Math.PI) / a) ** 2 * t) / 2);
  return Math.max(0, ((2 * Math.PI) / a ** 2) * sum);
}

/** How evidence adds up to a decision, and which answers and response times this leads to. */
export default function DiffusionModel(): React.ReactElement {
  const [level, setLevel] = useState(2);
  const [a, setA] = useState(1.4);
  const coherence = COHERENCES[level];
  const drift = K * coherence;
  const correct = 1 / (1 + Math.exp(-a * drift));
  const mean = T0 + (a / (2 * drift)) * Math.tanh((a * drift) / 2);
  // With drift, the density is multiplied by the same factor for both boundaries, except for the share of each.
  const times = Array.from({ length: STEPS }, (_, i) => (i + 0.5) * STEP);
  const heights = times.map(
    (t) => density(t, a) * Math.cosh((a * drift) / 2) * Math.exp((-(drift ** 2) * t) / 2),
  );
  const scale = 58 / Math.max(...heights) / correct;
  const hill = (share: number, sign: 1 | -1) => {
    const base = y((sign * a) / 2);
    const top = heights.map(
      (height, i) =>
        `L${x(T0 + times[i]).toFixed(1)} ${(base - sign * share * scale * height).toFixed(1)}`,
    );
    return `M${x(T0)} ${base}${top.join("")}L${x(END)} ${base}Z`;
  };
  const summary = `${percent(correct)} correct, after ${mean.toFixed(2)} seconds on average`;
  return (
    <figure className={styles.figure}>
      <figcaption>
        <b>Ten decisions, and what to expect from many.</b> Each line is the evidence of one
        decision. The hills show when the decisions end: above, the correct ones, and below, the
        errors.
      </figcaption>
      <svg viewBox="0 0 600 302" role="img" aria-label={`The diffusion decision model: ${summary}`}>
        <path className={styles.correct} d={hill(correct, 1)} />
        <path className={styles.wrong} d={hill(1 - correct, -1)} />
        <path
          className={styles.boundary}
          d={`M${x(0)} ${y(a / 2)}H${x(END)}M${x(0)} ${y(-a / 2)}H${x(END)}`}
        />
        <path className={styles.wait} d={`M${x(0)} ${y(0)}H${x(T0)}`} />
        {NOISE.map((noise, i) => {
          const path = decide(noise, a, drift);
          const end = path.at(-1)!;
          return (
            <polyline
              key={i}
              className={end > 0 ? styles.correct : styles.wrong}
              points={path
                .map((e, step) => `${x(T0 + step * STEP).toFixed(1)},${y(e).toFixed(1)}`)
                .join(" ")}
            />
          );
        })}
        <text x={x(T0) - 6} y={y(0) - 8} textAnchor="end">
          nondecision
        </text>
        <text x={x(T0) - 6} y={y(0) + 18} textAnchor="end">
          time
        </text>
        <text className={styles.name} x={x(END)} y={y(a / 2) - 9} textAnchor="end">
          correct
        </text>
        <text className={styles.name} x={x(END)} y={y(-a / 2) + 19} textAnchor="end">
          error
        </text>
        {[0, 0.5, 1, 1.5, 2, 2.5].map((time) => (
          <text
            key={time}
            x={x(time)}
            y="298"
            textAnchor={time ? (time < END ? "middle" : "end") : "start"}
          >
            {time ? `${time} s` : "0"}
          </text>
        ))}
      </svg>
      <div className={styles.controls}>
        <label>
          Coherence <b>{percent(coherence)}</b>
          <input
            type="range"
            max={COHERENCES.length - 1}
            value={level}
            autoComplete="off" // or Firefox moves the handle after a reload, without telling React
            aria-valuetext={percent(coherence)}
            onChange={({ target }) => setLevel(target.valueAsNumber)}
          />
        </label>
        <label>
          Boundary separation <b>{a.toFixed(1)}</b>
          <input
            type="range"
            min="0.8"
            max="2.2"
            step="0.1"
            value={a}
            autoComplete="off"
            onChange={({ target }) => setA(target.valueAsNumber)}
          />
        </label>
        <p aria-live="polite">{summary}</p>
      </div>
    </figure>
  );
}
