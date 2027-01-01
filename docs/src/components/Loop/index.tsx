import React from "react";
import styles from "./styles.module.css";

const STEPS = [
  {
    title: "The answer goes into your model",
    text: "The participant's browser fits your model to all answers so far. On a laptop, this usually takes less than a tenth of a second.",
    icon: (
      <>
        <path d="M3 20V4M3 20h18" />
        <path d="M6 16c4 0 4-9 7.5-9s3.5 9 7.5 9" />
      </>
    ),
  },
  {
    title: "The model weighs every question",
    text: "For each question on your list, it works out how much the answer would teach you about this participant.",
    icon: (
      <>
        <circle cx="6" cy="6" r="1.2" />
        <circle cx="6" cy="12" r="1.2" />
        <circle cx="6" cy="18" r="1.2" />
        <circle cx="13" cy="6" r="1.2" />
        <circle cx="13" cy="12" r="3" />
        <circle cx="13" cy="18" r="1.2" />
        <circle cx="20" cy="6" r="1.2" />
        <circle cx="20" cy="12" r="1.2" />
        <circle cx="20" cy="18" r="1.2" />
      </>
    ),
  },
  {
    title: "One of the best comes next",
    text: "The next trial shows it. The experiment stops after a fixed number of trials, or as soon as the estimates are precise enough.",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="M10 9.5v5l4-2.5z" />
      </>
    ),
  },
];

/** What happens after every answer. A dot runs along the border of the card, which joins the steps to a loop. */
export default function Loop(): React.ReactElement {
  return (
    <div className={styles.loop}>
      <ol className={styles.steps}>
        {STEPS.map(({ title, text, icon }) => (
          <li key={title}>
            <span className={styles.station}>
              <svg viewBox="0 0 24 24" aria-hidden>
                {icon}
              </svg>
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <p className={styles.again}>and again, until you know enough</p>
    </div>
  );
}
