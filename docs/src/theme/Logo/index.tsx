import React from "react";
import Link from "@docusaurus/Link";
import { useThemeConfig } from "@docusaurus/theme-common";
import type { Props } from "@theme/Logo";
import Mark from "@site/static/img/mark.svg";
import styles from "./styles.module.css";

/**
 * The logo of the shared jsPsych theme, with the mark of this package. Each dot is a question: the larger, the more its
 * answer would teach, and the orange one comes next. On hover the dots start equal, as before the first answer.
 */
export default function Logo({
  imageClassName,
  titleClassName,
  ...props
}: Props): React.ReactElement {
  const { navbar } = useThemeConfig();
  return (
    <Link to="/" {...props}>
      <div className={imageClassName}>
        <Mark className={styles.mark} aria-hidden />
      </div>
      {navbar.title && <b className={titleClassName}>{navbar.title}</b>}
    </Link>
  );
}
