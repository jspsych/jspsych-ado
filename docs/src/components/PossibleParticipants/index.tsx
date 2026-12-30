import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import Pile, { at, kind, later, side, stack, today, x } from "./Pile";
import type { Dots, Place } from "./Pile";
import { FIRST, PRIOR, choose, learn, range } from "./session";
import type { Answer, Question } from "./session";
import styles from "./styles.module.css";

/** Somebody's answers, shown before it is the reader's turn. */
const EXAMPLE = [
  { now: 38, days: 30, waited: true },
  { now: 44, days: 180, waited: false },
  { now: 40, days: 60, waited: true },
];
const AFTER_EXAMPLE = { now: 44, days: 90 }; // where the slider of the other figure starts
const QUESTIONS = 10; // for the reader

type Dot = Place & { from: Place; jumps: boolean; delay: number };
type Session = {
  example: boolean;
  belief: number[];
  question: Question;
  pile: Dots<Dot>;
  rows: (Answer & { pile: Dots })[]; // the answers so far, with the pile that each one found
};
type View = {
  session: Session;
  given?: boolean; // the answer whose effect is being shown
  landing?: boolean; // the dots are on their way to their new places
};

/** Moves the dots to new places. Those who gave the answer sink to the lowest ones, and the others land on top of them. */
function move(dots: Place[], { dots: places, size }: Dots, answer?: boolean): Dots<Dot> {
  const jumps = ({ waits }: Place) => answer !== undefined && waits !== answer;
  const lowest = [...places].sort((a, b) => a.level - b.level);
  const next = new Map<Place, Dot>();
  for (const group of [dots.filter((dot) => !jumps(dot)), dots.filter(jumps)]) {
    const order = (a: Place, b: Place) => a.x - b.x || b.y - a.y;
    const to = lowest.splice(0, group.length).sort(order);
    group.sort(order).forEach((from, i) => {
      const delay = jumps(from) ? 240 * to[i].level + ((i * 47) % 60) : 0;
      next.set(from, { ...to[i], from, jumps: jumps(from), delay });
    });
  }
  return { size, dots: dots.map((dot) => next.get(dot)!) };
}

function begin(example: boolean, dots?: Place[]): Session {
  const question = example ? EXAMPLE[0] : choose(FIRST);
  const pile = stack(PRIOR, question);
  return { example, belief: PRIOR, question, pile: move(dots ?? pile.dots, pile), rows: [] };
}

function proceed({ example, belief, question, pile, rows }: Session, waited: boolean): Session {
  const answer = { ...question, waited };
  const after = learn(belief, answer);
  const next = example ? (EXAMPLE[rows.length + 1] ?? AFTER_EXAMPLE) : choose(after, answer);
  return {
    example,
    belief: after,
    question: next,
    pile: move(pile.dots, stack(after, next), waited),
    rows: [
      ...rows,
      { ...answer, pile: stack(belief, question, { first: waited, height: 44, size: 7 }) },
    ],
  };
}

/** After the example. */
export const START = EXAMPLE.reduce((session, { waited }) => proceed(session, waited), begin(true));

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The distribution of the discount rate after each answer, as 100 possible participants. */
export default function PossibleParticipants(): React.ReactElement {
  const [{ session, given, landing }, setView] = useState<View>({ session: START });
  const { example, belief, question, pile, rows } = session;
  const group = useRef<SVGGElement>(null);
  const prompt = useRef<HTMLParagraphElement>(null);
  const timer = useRef(0);
  const touched = useRef(false);
  const pressed = useRef(-Infinity);
  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      timer.current = window.setTimeout(resolve, ms);
    });

  useLayoutEffect(() => {
    if (session === START || still()) return;
    pile.dots.forEach(({ x, y, from, jumps, delay }, i) => {
      const lift = jumps ? 100 + 0.5 * Math.abs(x - from.x) : 0;
      group.current!.children[i].animate(
        Array.from({ length: 13 }, (_, step) => {
          const t = step / 12;
          return {
            translate: `${from.x + (x - from.x) * t}px ${from.y + (y - from.y) * t - lift * t * (1 - t)}px`,
          };
        }),
        { duration: jumps ? 500 : 400, delay, easing: "ease-in-out", fill: "backwards" },
      );
    });
  }, [pile]);

  async function answer(session: Session, given: boolean) {
    if (!still()) {
      setView({ session, given });
      await pause(session.example ? 250 : 400); // the reader has to look from the button to the pile
    }
    session = proceed(session, given);
    if (!still()) {
      setView({ session, given, landing: true });
      await pause(900);
    }
    setView({ session });
    return session;
  }

  async function play() {
    let session = begin(true, pile.dots);
    setView({ session });
    await pause(300);
    for (const { waited } of EXAMPLE) {
      await pause(300);
      session = await answer(session, waited);
    }
  }

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) return;
        observer.disconnect();
        if (!touched.current && !still()) play();
      },
      // In a high window, the pile is in view long before the reader gets there.
      { threshold: 0.9, rootMargin: `0px 0px ${Math.min(0, 100 * (1000 / innerHeight - 1))}%` },
    );
    observer.observe(group.current!.ownerSVGElement!);
    return () => {
      observer.disconnect();
      clearTimeout(timer.current);
    };
  }, []);

  const over = rows.length === (example ? EXAMPLE.length : QUESTIONS) && !landing;
  const film = example && !over;
  const busy = film || given !== undefined;
  const click = (action: () => void) => () => {
    // The second half of a double click would answer a question that nobody has read.
    if (busy || performance.now() - pressed.current < 600) return;
    touched.current = true;
    action();
    pressed.current = performance.now();
  };
  const start = click(() => setView({ session: begin(false, pile.dots) }));

  // The button that was pressed may be gone, and the focus with it.
  useEffect(() => {
    if (touched.current && document.activeElement === document.body)
      prompt.current!.focus({ preventScroll: true });
  }, [example, over]);

  // The reader's own answers join the list with the next question, not while the dots are in the air.
  const past = landing && !example ? rows.slice(0, -1) : rows;
  const shown = landing ? rows.at(-1)! : { ...question, pile };
  const waiting = shown.pile.dots.filter(({ waits }) => waits).length;
  const [low, high] = range(belief).map((k) => Number(k.toPrecision(2)));
  const [from, to] = [low, high].map((k) => x(Math.log(k)));
  const when = ["At first", "After 1 answer"][rows.length] ?? `After ${rows.length} answers`;
  const look = ({ waits }: Dot) => {
    if (landing || over) return kind(rows.at(-1)!.waited);
    return clsx(kind(waits), given !== undefined && waits !== given && styles.gone);
  };
  return (
    <figure
      className={styles.figure}
      onFocus={() => {
        touched.current = true; // the example must not take away the button that somebody has reached with the keyboard
      }}
    >
      <figcaption>
        <b>Who could have given these answers?</b> Each of the 100 dots is a possible participant,
        from patient to impatient. After every answer, the dots that would have chosen differently
        join the others, so there are always 100. First an example, then it is your turn.
      </figcaption>
      <ol className={styles.rows}>
        {!past.length && (
          <li>
            <p>
              1 <i />
              <b>The first answer</b> <span>will appear here</span>
            </p>
            <svg viewBox="0 0 500 45" aria-hidden="true">
              <path d="M0 44.5H500" />
            </svg>
          </li>
        )}
        {past
          .map((row, i) => ({ ...row, number: i + 1 }))
          .filter((_, i) => i === 0 || i > past.length - 3)
          .map((row) => (
            <li key={row.number}>
              <p>
                {row.number} <i className={kind(row.waited)} />
                <b>{row.waited ? later(row) : today(row)}</b>{" "}
                <span>not {row.waited ? today(row) : later(row)}</span>
              </p>
              <svg viewBox="0 0 500 45" style={side(row.pile)} aria-hidden="true">
                {row.pile.dots.map((dot, i) => (
                  <rect
                    key={i}
                    rx="1"
                    className={clsx(kind(dot.waits), dot.waits !== row.waited && styles.gone)}
                    style={{ translate: at(dot) }}
                  />
                ))}
                <path d="M0 44.5H500" />
              </svg>
            </li>
          ))}
      </ol>
      {/* In a page that the browser translates, changing text would crash React or keep old numbers. */}
      <div className={styles.turn} translate="no">
        <div className={styles.ask}>
          <p className={styles.wide} ref={prompt} tabIndex={-1}>
            {!example && !over && <span>{rows.length + (landing ? 0 : 1)} </span>}
            <b>
              {example
                ? "This is an example."
                : over
                  ? `That was question ${QUESTIONS}, the last one.`
                  : "What would you choose?"}
            </b>
          </p>
          {over && example && (
            <button type="button" className={styles.start} onClick={start}>
              Your turn
            </button>
          )}
          {!over &&
            [true, false].map((waits) => (
              <button
                key={`${waits}`}
                type="button"
                aria-disabled={busy}
                data-given={given === undefined ? undefined : waits === given}
                onClick={click(() => answer(session, waits))}
              >
                <i className={kind(waits)} />
                <b>{waits ? later(shown) : today(shown)}</b>
                <small>{waits ? `${waiting} would wait` : `${100 - waiting} would take it`}</small>
              </button>
            ))}
        </div>
        <Pile
          pile={pile}
          group={group}
          look={look}
          // Those that jump become like the others in the air.
          delay={({ jumps, delay }) => (landing && jumps ? delay + 150 : 0)}
        >
          <path
            className={styles.range}
            d="M0 161h1"
            style={{ translate: `${from}px`, scale: `${to - from} 1` }}
          />
        </Pile>
        <div className={styles.status}>
          <p aria-live={film ? "off" : "polite"} aria-atomic="true">
            <i className={styles.range} />
            {/* One text, or screen readers say the sentence once for every part that changes. */}
            <span>{`${when}, k is between ${low} and ${high} with 95% probability.`}</span>
          </p>
          <button
            type="button"
            className={clsx(example && styles.again)}
            aria-disabled={busy}
            onClick={example ? click(play) : start}
          >
            {example ? "Replay" : "Start over"}
          </button>
        </div>
      </div>
    </figure>
  );
}
