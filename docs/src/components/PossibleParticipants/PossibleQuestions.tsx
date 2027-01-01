import React, { useState } from "react";
import clsx from "clsx";
import Pile, { kind, later, today } from "./Pile";
import { START } from "./index";
import { chance, openness, participants, rate } from "./session";
import styles from "./styles.module.css";

const { belief, pile } = START;
const QUESTIONS = Array.from({ length: 38 }, (_, i) => ({ ...START.question, now: 2 * (i + 2) }));
const RATINGS = QUESTIONS.map((question) => rate(belief, question));
const BEST = Math.max(...RATINGS);
const isGood = (rating: number) => rating >= 0.9 * BEST;
// The dots in the order in which they stop waiting if there is more money today. So as many wait as the text says.
const ORDER = pile.dots
  .map((dot) => {
    const waits = QUESTIONS.filter((question) => chance(belief, question, dot.log_k) > dot.level);
    return { ...dot, until: waits.length };
  })
  .sort((a, b) => b.until - a.until || a.level - b.level);

/** The 100 possible participants after the example of the other figure, and how each question would divide them. */
export default function PossibleQuestions(): React.ReactElement {
  const [chosen, setChosen] = useState(
    QUESTIONS.findIndex(({ now }) => now === START.question.now),
  );
  const question = QUESTIONS[chosen];
  const waiting = participants(belief, question).filter(({ waits }) => waits).length;
  const dots = ORDER.map((dot, i) => ({ ...dot, waits: i < waiting }));
  const { now, known } = openness(belief, question);
  const uncertain = now.toFixed(2);
  const rating = (now - known).toFixed(2);
  const best = isGood(RATINGS[chosen]) ? ", one of the best" : "";
  return (
    <figure className={styles.figure}>
      <figcaption>
        <b>Which question is worth asking?</b> These are the 100 dots after the example. Move the
        slider to ask them another question. The bars are the ratings, the best ones highlighted.
      </figcaption>
      <div className={styles.turn} translate="no">
        <div className={styles.ask}>
          <div className={styles.wide}>
            <svg
              className={styles.ratings}
              viewBox="0 0 37 20"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {RATINGS.map((rating, i) => (
                <path
                  key={i}
                  className={clsx(isGood(rating) && styles.good, i === chosen && styles.chosen)}
                  d={`M${i} 20v${-20 * (rating / BEST)}`}
                />
              ))}
            </svg>
            <input
              type="range"
              aria-label="Money today"
              aria-valuetext={`${today(question)}: ${100 - waiting} would take it. Rating ${rating}${best}.`}
              autoComplete="off" // or Firefox moves the handle after a reload, without telling React
              max={QUESTIONS.length - 1}
              value={chosen}
              onChange={({ target }) => setChosen(target.valueAsNumber)}
            />
          </div>
          {[true, false].map((waits) => (
            <p key={`${waits}`}>
              <i className={kind(waits)} />
              <b>{waits ? later(question) : today(question)}</b>
              <small>{waits ? `${waiting} would wait` : `${100 - waiting} would take it`}</small>
            </p>
          ))}
          <p className={styles.wide}>
            {/* The second number is the difference of the others, so that the rounded ones add up. */}
            Rating: {uncertain} − {(+uncertain - +rating).toFixed(2)} = <b>{rating}</b>
          </p>
        </div>
        <Pile pile={{ ...pile, dots }} />
      </div>
    </figure>
  );
}
