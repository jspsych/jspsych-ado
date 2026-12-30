import React, { useEffect, useRef } from "react";
import clsx from "clsx";
import { useColorMode } from "@docusaurus/theme-common";
import styles from "./styles.module.css";

type Dot = {
  x: number;
  y: number;
  /** The probability that a participant with each of RATES waits. */
  waits: number[];
  teaches: number;
  size: number;
  before: number;
  distance: number;
};

const normalize = (weights: number[]) => {
  const sum = weights.reduce((a, b) => a + b);
  return weights.map((w) => w / sum);
};
// Discount rates that a participant may have (as log k), and how likely each is before the first answer.
const RATES = Array.from({ length: 61 }, (_, i) => -9 + i / 6);
const PRIOR = normalize(RATES.map((rate) => Math.exp(-0.5 * ((rate + 4) / 2) ** 2)));
const QUESTIONS = 9; // then somebody else takes part
const TURN = 3200; // ms

const entropy = (p: number) =>
  p <= 0 || p >= 1 ? 0 : -p * Math.log(p) - (1 - p) * Math.log(1 - p);
const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
const oneOf = <T,>(list: T[]) => list[Math.floor(list.length * Math.random())];

/**
 * A session with a simulated participant, as a field of dots. Each dot is a question, "this much money now, or $80
 * later?": to the right, later is further away; at the bottom, there is less money now. Its size is how much the answer
 * would teach. The orange one is asked, and what the answer teaches spreads from there. Questions are asked `from` one
 * part of the width `to` another, where nothing covers them.
 */
export default function QuestionField({
  className,
  from,
  to,
  paused,
}: {
  className?: string;
  from: number;
  to: number;
  paused: boolean;
}): React.ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  const { colorMode } = useColorMode();

  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext("2d")!;
    const style = getComputedStyle(canvas);
    const [green, orange] = [style.color, style.accentColor];
    const still = paused || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dots: Dot[] = [];
    let gap = 0;
    let weights = PRIOR;
    let rate = 0; // of the participant
    let count = 0;
    let asked: Dot | undefined;
    let started = 0;
    let frame = 0;
    let timer = 0;

    /** The mutual information of a response and the discount rate. */
    const information = (dot: Dot) => {
      const average = (value: (p: number) => number) =>
        dot.waits.reduce((sum, p, i) => sum + weights[i] * value(p), 0);
      return entropy(average((p) => p)) - average(entropy);
    };

    const resize = () => {
      for (const dot of dots) dot.teaches = information(dot);
      const best = Math.max(...dots.map((dot) => dot.teaches));
      for (const dot of dots) {
        dot.before = dot.size;
        dot.size = gap * (0.05 + 0.4 * (dot.teaches / best) ** 0.8);
        dot.distance = asked ? Math.hypot(dot.x - asked.x, dot.y - asked.y) : 0;
      }
    };

    /** One of the best questions, its answer, and what it teaches. */
    const ask = () => {
      const { clientWidth: width } = canvas;
      const seen = dots.filter(({ x }) => x > from * width && x < to * width);
      const best = Math.max(...seen.map((dot) => dot.teaches));
      asked = oneOf(seen.filter((dot) => dot.teaches >= 0.9 * best));
      if (count++ % QUESTIONS === 0) rate = oneOf(RATES.slice(28, 46));
      const waited = Math.random() < asked.waits[RATES.indexOf(rate)];
      weights =
        count % QUESTIONS === 0
          ? PRIOR
          : normalize(weights.map((w, i) => w * (waited ? asked!.waits[i] : 1 - asked!.waits[i])));
      resize();
    };

    const draw = (time: number) => {
      const past = time - started;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = green;
      context.beginPath();
      for (const dot of dots) {
        const arrived = ease((past - 700 - 0.8 * dot.distance) / 700);
        const size = dot.before + (dot.size - dot.before) * arrived;
        context.moveTo(dot.x + size, dot.y);
        context.arc(dot.x, dot.y, size, 0, 7);
      }
      context.fill();
      if (asked) {
        context.save();
        context.globalAlpha = ease(past / 300) * (1 - ease((past - 1500) / 900));
        context.fillStyle = orange;
        context.beginPath();
        context.arc(asked.x, asked.y, gap * (0.25 + 0.2 * ease(past / 500)), 0, 7);
        context.fill();
        context.restore();
      }
      if (!still && past < TURN - 100) frame = requestAnimationFrame(draw);
    };

    const stop = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
    const turn = () => {
      stop();
      ask();
      started = performance.now();
      frame = requestAnimationFrame(draw);
      timer = window.setTimeout(turn, TURN);
    };

    const start = () => {
      stop();
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return; // not laid out yet: the observer will call again
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.scale(ratio, ratio);
      gap = width < 700 ? 40 : 56;
      const columns = Math.ceil(width / gap);
      dots = Array.from({ length: columns * Math.ceil(height / gap) }, (_, i) => {
        const [x, y] = [(0.5 + (i % columns)) * gap, (0.5 + Math.floor(i / columns)) * gap];
        const [days, now] = [Math.exp((6.6 * x) / width), 80 * (1 - y / height)];
        const waits = RATES.map(
          (r) => 1 / (1 + Math.exp((now - 80 / (1 + Math.exp(r) * days)) / 4)),
        );
        return { x, y, waits, teaches: 0, size: 0, before: 0, distance: 0 };
      });
      [weights, count, asked] = [PRIOR, 0, undefined];
      resize();
      if (still) for (let i = 0; i < 3; i++) ask();
      else for (const dot of dots) dot.before = dot.size;
      started = still ? -600 : -Infinity; // still: the moment in which the third question is asked
      draw(0);
      if (!still) timer = window.setTimeout(turn, 1200);
    };

    const size = new ResizeObserver(start);
    const visibility = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting) size.observe(canvas);
      else {
        size.disconnect();
        stop();
      }
    });
    visibility.observe(canvas);
    return () => {
      visibility.disconnect();
      size.disconnect();
      stop();
    };
  }, [colorMode, from, to, paused]);

  return <canvas ref={ref} className={clsx(styles.field, className)} aria-hidden />;
}
