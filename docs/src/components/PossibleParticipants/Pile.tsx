import React from "react";
import { TIMES } from "@site/src/components/LiveExperiment/ValueChart";
import { participants } from "./session";
import type { Question } from "./session";
import styles from "./styles.module.css";

/** A dot in a column. `level` is how high in its column it is, from 0 to 1. */
export type Place = { log_k: number; x: number; y: number; waits: boolean; level: number };
export type Dots<P = Place> = { dots: P[]; size: number };

const TICKS = [0.0001, 0.001, 0.01, 0.1, 1, 10];
const UNIT = 27; // the width of 1 on the scale of log k, whose middle is -4
export const x = (log_k: number) => 250 + UNIT * (log_k + 4);

export const later = ({ days }: Question) => `$80 in ${TIMES[days]}`;
export const today = ({ now }: Question) => `$${now} today`;
export const kind = (waits: boolean) => (waits ? styles.waits : styles.takes);
export const at = ({ x, y }: Place) => `${x.toFixed(1)}px ${y.toFixed(1)}px`;
export const side = ({ size }: Dots) => ({ "--side": 0.84 * size }) as React.CSSProperties;

/** 100 possible participants in columns, those who give the answer `first` at the bottom. The dots shrink until they fit. */
export function stack(
  belief: number[],
  question: Question,
  { first = true, height = 160, size = 10 } = {},
): Dots {
  const people = participants(belief, question);
  people.sort((a, b) => +(b.waits === first) - +(a.waits === first));
  for (; ; size *= 0.98) {
    const heights: Record<number, number> = {};
    const dots = people.map(({ log_k: own, waits }) => {
      const column = Math.round((x(own) - 250) / size);
      const row = (heights[column] = (heights[column] ?? 0) + 1);
      const log_k = (column * size) / UNIT - 4;
      return { log_k, x: x(log_k), y: height - (row - 0.5) * size, waits, column, row };
    });
    if (Math.max(...Object.values(heights)) * size <= height)
      return {
        size,
        dots: dots.map((dot) => ({ ...dot, level: (dot.row - 0.5) / heights[dot.column] })),
      };
  }
}

/** The pile of dots over the discount rate. */
export default function Pile<P extends Place>({
  pile,
  look = ({ waits }) => kind(waits),
  delay,
  group,
  children,
}: {
  pile: Dots<P>;
  look?: (dot: P) => string;
  delay?: (dot: P) => number;
  group?: React.Ref<SVGGElement>;
  children?: React.ReactNode;
}): React.ReactElement {
  return (
    <svg
      viewBox="0 0 500 198"
      role="img"
      aria-label="100 dots over the discount rate k, from patient on the left to impatient on the right"
      style={side(pile)}
    >
      <g ref={group} className={styles.pile}>
        {pile.dots.map((dot, i) => (
          <rect
            key={i}
            rx="1" // or Safari ignores the one in the style sheet before version 17.4
            className={look(dot)}
            style={{ translate: at(dot), transitionDelay: delay && `${delay(dot)}ms` }}
          />
        ))}
      </g>
      <path d="M0 160.5H500" />
      {children}
      {TICKS.map((k) => (
        <text key={k} x={x(Math.log(k))} y="177">
          {k}
        </text>
      ))}
      <text y="195" textAnchor="start">
        patient
      </text>
      <text x="250" y="195">
        discount rate k, per day
      </text>
      <text x="500" y="195" textAnchor="end">
        impatient
      </text>
    </svg>
  );
}
