"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { Tag } from "@/components/tag";
import { api, isAbort } from "@/lib/api/client";
import { USE_MOCKS } from "@/lib/api/mode";
import { ApiError } from "@/lib/api/errors";
import type { Evidence } from "@/lib/api/types";
import { formatDate, formatUtc } from "@/lib/format";
import { usePlan } from "@/lib/plan-context";
import shared from "../../review/review.module.css";
import styles from "../evidence.module.css";

type Load =
  | { key: string; status: "ready"; records: Evidence[] }
  | { key: string; status: "error"; error: ApiError };

/**
 * Evidence (design.md 6.1): every record the run's agents saved, grouped by source, as the API
 * returned them (GET /runs/{id}/evidence). A filter narrows the list; nothing is summarised.
 */
export function EvidenceView() {
  const { runId } = usePlan();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [query, setQuery] = useState("");
  const key = `${runId}#${attempt}`;

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    api
      .getEvidence(runId, controller.signal)
      .then((records) => setLoad({ key, status: "ready", records }))
      .catch((error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return;
        setLoad({ key, status: "error", error: error instanceof ApiError ? error : new ApiError("bad_response", null) });
      });
    return () => controller.abort();
  }, [runId, key]);

  const current = load && load.key === key ? load : null;
  const records = useMemo(() => (current?.status === "ready" ? current.records : []), [current]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return records;
    return records.filter((record) =>
      [record.claim, record.source_name, record.publisher, record.source_id].some((text) =>
        text.toLowerCase().includes(needle),
      ),
    );
  }, [records, query]);
  const groups = useMemo(() => {
    const map = new Map<string, Evidence[]>();
    for (const record of filtered) map.set(record.source_name, [...(map.get(record.source_name) ?? []), record]);
    return [...map.entries()];
  }, [filtered]);

  if (!runId) {
    return (
      <div className={shared.page}>
        <h1 className={shared.title}>Evidence</h1>
        <div className={shared.empty}>
          <p className={shared.emptyLead}>No analysis has gathered evidence yet.</p>
          <p className={shared.muted}>Evidence appears here once the agents of an analysis you started have run.</p>
          <Link href="/setup" className={shared.primaryLink}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Reveal className={shared.page}>
      <header className={shared.headerText}>
        <h1 className={shared.title} data-reveal="words">
          <SplitWords text="Evidence" />
        </h1>
        <p className={shared.statement}>
          {current?.status === "ready"
            ? `${records.length} record${records.length === 1 ? "" : "s"} from ${new Set(records.map((r) => r.source_name)).size} source${new Set(records.map((r) => r.source_name)).size === 1 ? "" : "s"}.`
            : current?.status === "error"
              ? "The evidence could not be loaded."
              : "Reading the evidence…"}
        </p>
        <dl className={shared.meta}>
          <div>
            <dt>Run ID</dt>
            <dd className="mono">{runId}</dd>
          </div>
        </dl>
      </header>

      {current?.status === "error" ? (
        <div className={shared.empty} role="alert">
          <p className={shared.emptyLead}>
            <Tag kind="alert">Not loaded</Tag> {current.error.serverDetail ?? current.error.message}
          </p>
          <button type="button" className={styles.button} onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : null}

      {current?.status === "ready" && records.length === 0 ? (
        <div className={shared.empty}>
          <p className={shared.emptyLead}>This run has no evidence records.</p>
          <p className={shared.muted}>
            {USE_MOCKS
              ? "Mock runs return no agent outputs, so they carry no evidence."
              : "The agents returned no sourced facts for this run, for example when no data source is connected."}
          </p>
        </div>
      ) : null}

      {records.length ? (
        <>
          <div className={styles.filter}>
            <label htmlFor="evidence-filter" className={shared.label}>
              Filter
            </label>
            <input
              id="evidence-filter"
              type="search"
              className={styles.input}
              value={query}
              placeholder="Source, publisher or claim"
              aria-describedby="evidence-count"
              onChange={(event) => setQuery(event.target.value)}
            />
            <p id="evidence-count" className={shared.help} aria-live="polite">
              Showing {filtered.length} of {records.length}
            </p>
          </div>

          <div className={styles.groups}>
            {groups.map(([source, items]) => (
              <section key={source} className={shared.section} aria-label={source} data-reveal="up">
                <h2 className={styles.groupTitle}>
                  {source} <span className={styles.groupCount}>{items.length}</span>
                </h2>
                <ul className={styles.records}>
                  {items.map((record) => (
                    <li key={record.source_id} className={styles.record}>
                      <p className={styles.claim}>{record.claim}</p>
                      <dl className={styles.recordMeta}>
                        <div>
                          <dt>Publisher</dt>
                          <dd>{record.publisher}</dd>
                        </div>
                        <div>
                          <dt>Retrieved</dt>
                          <dd>{formatUtc(record.retrieved_at)}</dd>
                        </div>
                        <div>
                          <dt>Data date</dt>
                          <dd>{record.data_date ? formatDate(record.data_date) : "Not given"}</dd>
                        </div>
                        <div>
                          <dt>Link</dt>
                          <dd>
                            {record.url ? (
                              <a href={record.url} target="_blank" rel="noreferrer">
                                Open the source
                              </a>
                            ) : (
                              "None: produced by Nexora"
                            )}
                          </dd>
                        </div>
                      </dl>
                      <p className={`${styles.sourceId} mono`}>{record.source_id}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groups.length === 0 ? <p className={shared.muted}>No record matches “{query}”.</p> : null}
          </div>
        </>
      ) : null}

      <p className={shared.small}>Decision support only. Not regulated financial advice.</p>
    </Reveal>
  );
}
