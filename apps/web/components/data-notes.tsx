import { Tag } from "@/components/tag";
import { NEWSDATA_HOME } from "@/lib/data-sources";
import styles from "./data-notes.module.css";

/**
 * A visible label for figures computed from the synthetic price series. Shown wherever such
 * figures appear (Dashboard, Review, Report), never folded away.
 */
export function SyntheticDataNote({ symbols, subject }: { symbols: string[]; subject: string }) {
  if (!symbols.length) return null;
  const names = symbols.join(" and ");
  return (
    <p className={styles.note}>
      <Tag kind="provisional">Synthetic data</Tag>{" "}
      <span>
        {subject} use <span className="mono">{names}</span>, a synthetic price series made from a
        fixed seed. It is not market data: there is no open ADX or DFM price feed.
      </span>
    </p>
  );
}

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
