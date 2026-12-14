import { NEWSDATA_HOME } from "@/lib/data-sources";
import styles from "./data-notes.module.css";

/** NewsData.io's terms ask for attribution wherever its headlines appear. */
export function NewsDataCredit() {
  return (
    <p className={styles.credit}>
      News data by{" "}
      <a href={NEWSDATA_HOME} target="_blank" rel="noreferrer">
        NewsData.io
      </a>
    </p>
  );
}
