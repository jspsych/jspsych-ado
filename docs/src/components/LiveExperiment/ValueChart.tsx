import React, { useEffect, useRef, useState } from "react";
import styles from "./styles.module.css";

/** What the model knows about log k, the discount rate: the estimate between the two ends of its 80% range. */
export type Belief = number[];
export type Question = { days: number; now: number };
export type Answer = Question & { waited: boolean };

export const LATER = 80;
export const TIMES: Record<number, string> = {
  2: "2 days",
  7: "a week",
  14: "2 weeks",
  30: "a month",
  60: "2 months",
  90: "3 months",
  180: "6 months",
  365: "a year",
};
const TICKS = {
  2: "after 2 days",
  14: "2 weeks",
  30: "1 month",
  90: "3 months",
  365: "1 year",
};

/** What $80 after this many days are worth today. */
export const worth = (log_k: number, days: number) => LATER / (1 + Math.exp(log_k) * days);

const x = (days: number) => 38 + (Math.log(days / 2) / Math.log(365 / 2)) * 396;
const y = (dollars: number) => 194 - 2.2 * dollars;
const DAYS = Array.from({ length: 49 }, (_, i) => 2 * (365 / 2) ** (i / 48));
const line = (log_k: number) =>
  DAYS.map((days) => `${x(days).toFixed(2)} ${y(worth(log_k, days)).toFixed(2)}`);

/** Glides from the last belief to the new one. */
function useGlide(belief: Belief): Belief {
  const [shown, setShown] = useState(belief);
  const last = useRef(shown);
  useEffect(() => {
    const from = last.current;
    const started = performance.now();
    const time = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 700;
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, now - started) / time);
      const eased = 1 - (1 - part) ** 3;
      last.current = belief.map((log_k, i) => from[i] + (log_k - from[i]) * eased);
      setShown(last.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, belief);
  return shown;
}

/** The estimated value today of $80, by delay, with the questions so far. */
export default function ValueChart({
  belief,
  answers,
  next,
}: {
  belief: Belief;
  answers: Answer[];
  next?: Question;
}): React.ReactElement {
  const [low, mean, high] = useGlide(belief);
  const band = [...line(low), ...line(high).reverse()];
  const [most, value, least] = belief.map((log_k) => worth(log_k, 30));
  const label = `The estimated value today of $80, by delay. In a month, it is worth about $${Math.round(value)} today, with an 80% range from $${Math.floor(least)} to $${Math.ceil(most)}.`;
  return (
    <svg className={styles.chart} viewBox="0 0 444 220" role="img" aria-label={label}>
      {[0, 40, 80].map((dollars) => (
        <g key={dollars}>
          <line className={styles.grid} x1="38" x2="434" y1={y(dollars)} y2={y(dollars)} />
          <text x="31" y={y(dollars) + 4} textAnchor="end">
            ${dollars}
          </text>
        </g>
      ))}
      {Object.entries(TICKS).map(([days, text]) => (
        <text
          key={days}
          className={days === "14" ? styles.minor : undefined}
          x={x(+days)}
          y="213"
          textAnchor={days === "2" ? "start" : days === "365" ? "end" : "middle"}
        >
          {text}
        </text>
      ))}
      <path className={styles.band} d={`M${band.join("L")}Z`} />
      <path className={styles.curve} d={`M${line(mean).join("L")}`} />
      {answers.map(({ days, now, waited }, i) => (
        <g key={i} className={waited ? styles.waited : styles.took}>
          <title>{`Question ${i + 1}: $${now} today or $80 in ${TIMES[days]}. You ${waited ? "waited" : "took the money today"}.`}</title>
          {waited ? (
            <circle cx={x(days)} cy={y(now)} r="5.5" />
          ) : (
            <path d={`M${x(days)} ${y(now) - 7}l7 7l-7 7l-7-7Z`} />
          )}
        </g>
      ))}
      {next && (
        <g key={answers.length} className={styles.next}>
          <circle cx={x(next.days)} cy={y(next.now)} r="8" />
          <circle cx={x(next.days)} cy={y(next.now)} r="8" />
        </g>
      )}
    </svg>
  );
}
