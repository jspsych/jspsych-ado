import React from "react";
import styles from "./styles.module.css";

/** What happens after every answer. A dot runs along the border of the card, which joins the steps to a loop. */
export default function Loop(): React.ReactElement {
  return (
    <div className={styles.loop}>
      <ol className={styles.steps}>
        <li>
          <svg viewBox="-14 -14 52 52" aria-hidden>
            <path d="M3 20V4M3 20h18" />
            <path d="M6 16c4 0 4-9 7.5-9s3.5 9 7.5 9" />
          </svg>
          <h3>The answer goes into your model</h3>
          <p>
            The participant's browser fits your model to all answers so far. On a laptop, this
            usually takes less than a tenth of a second.
          </p>
        </li>
        <li>
          <svg viewBox="-14 -14 52 52" aria-hidden>
            <circle cx="6" cy="6" r="1.2" />
            <circle cx="6" cy="12" r="1.2" />
            <circle cx="6" cy="18" r="1.2" />
            <circle cx="13" cy="6" r="1.2" />
            <circle cx="13" cy="12" r="3" />
            <circle cx="13" cy="18" r="1.2" />
            <circle cx="20" cy="6" r="1.2" />
            <circle cx="20" cy="12" r="1.2" />
            <circle cx="20" cy="18" r="1.2" />
          </svg>
          <h3>The model weighs every question</h3>
          <p>
            For each question on your list, it works out how much the answer would teach you about
            this participant.
          </p>
        </li>
        <li>
          <svg viewBox="-14 -14 52 52" aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="M10 9.5v5l4-2.5z" />
          </svg>
          <h3>One of the best comes next</h3>
          <p>
            The next trial shows it. The experiment stops after a fixed number of trials, or as soon
            as the estimates are precise enough.
          </p>
        </li>
      </ol>
      <p className={styles.again}>and again, until you know enough</p>
    </div>
  );
}
