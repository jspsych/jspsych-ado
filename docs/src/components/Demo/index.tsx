import React, { useState } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { DEMOS, Drawing } from "../Demos";
import styles from "./styles.module.css";

/** One of the demos inside a page. It starts on a click, because jsPsych takes the keyboard focus. */
export default function Demo({ name }: { name: string }): React.ReactElement {
  const [started, setStarted] = useState(false);
  const demo = DEMOS.find((d) => d.name === name)!;
  const address = useBaseUrl(`/demos/${name}/`);
  return (
    <div className={styles.demo}>
      {started ? (
        <iframe src={address} title={demo.title} />
      ) : (
        <button type="button" className="clean-btn" onClick={() => setStarted(true)}>
          <Drawing demo={demo} />
          <span className="button button--primary">
            Take part{demo.keyboard && " (needs a keyboard)"}
          </span>
        </button>
      )}
    </div>
  );
}
