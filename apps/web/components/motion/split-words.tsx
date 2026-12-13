import { Fragment } from "react";
import styles from "./motion.module.css";

/**
 * Splits a line into words, each in its own clipping mask, so headings can rise into place
 * word by word. The text stays plain inline text for assistive technology.
 */
export function SplitWords({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          <span className={styles.word}>
            <span className={styles.wordInner} data-word="">
              {word}
            </span>
          </span>
          {index < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}
