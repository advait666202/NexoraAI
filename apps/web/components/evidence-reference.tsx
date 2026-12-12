import { Tag, type TagKind } from "./tag";
import styles from "./evidence-reference.module.css";

export interface EvidenceDetail {
  /** Who or what produced the figure. */
  source: string;
  /** How it was produced, in plain words, from the documented contract. */
  method?: string;
  /** The date the API supplied, already formatted, or null when the API gives none. */
  date: string | null;
  /** A link the API supplied, or null (engine-computed figures have none). */
  url: string | null;
  /** Provenance of the figure (design.md 6.4). */
  status: { kind: TagKind; label: string };
}

/**
 * design.md 6.3: the evidence behind a figure, reachable from the figure itself. Missing
 * fields are shown as missing, never filled in.
 */
export function EvidenceReference({ subject, detail }: { subject: string; detail: EvidenceDetail }) {
  return (
    <details className={styles.evidence}>
      <summary>
        Evidence<span className="visually-hidden"> for {subject}</span>
      </summary>
      <dl className={styles.list}>
        <div>
          <dt>Source</dt>
          <dd>{detail.source}</dd>
        </div>
        {detail.method ? (
          <div>
            <dt>Method</dt>
            <dd>{detail.method}</dd>
          </div>
        ) : null}
        <div>
          <dt>Date</dt>
          <dd>{detail.date ?? <Tag kind="provisional">Not provided by the API</Tag>}</dd>
        </div>
        <div>
          <dt>Link</dt>
          <dd>
            {detail.url ? (
              <a href={detail.url} target="_blank" rel="noopener noreferrer">
                Open the source<span className="visually-hidden"> for {subject} (opens in a new tab)</span>
              </a>
            ) : (
              "None. The engine computed this figure; there is no external source."
            )}
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <Tag kind={detail.status.kind}>{detail.status.label}</Tag>
          </dd>
        </div>
      </dl>
    </details>
  );
}
