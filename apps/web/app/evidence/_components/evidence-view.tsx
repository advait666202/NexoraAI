"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { Tag } from "@/components/tag";
import { api, isAbort } from "@/lib/api/client";
import { USE_MOCKS } from "@/lib/api/mode";
import { ApiError } from "@/lib/api/errors";
import type { Evidence } from "@/lib/api/types";
import {
  ORIGIN_LABEL,
  readEvidenceFocus,
  recordOrigin,
  type EvidenceFocus,
  type RecordOrigin,
} from "@/lib/evidence-link";
import { NewsDataCredit } from "@/components/data-notes";
import { isNewsEvidence, isSyntheticSymbol } from "@/lib/data-sources";
import { formatDate, formatUtc } from "@/lib/format";
import { usePlan } from "@/lib/plan-context";
import shared from "../../review/review.module.css";
import styles from "../evidence.module.css";

type Load =
  | { key: string; status: "ready"; records: Evidence[] }
  | { key: string; status: "error"; error: ApiError };

type OriginFilter = "all" | RecordOrigin;

/** The Evidence page with the record named in the URL in focus (see page.tsx). */
export function EvidenceFromUrl() {
  const params = useSearchParams();
  return <EvidenceView focus={readEvidenceFocus(params)} />;
}

/**
 * Evidence (design-spec 7.4): every record the run's agents saved, grouped by source, as the API
 * returned them (GET /runs/{id}/evidence). Opened from a figure, it starts with that figure and
 * its record. Each record says whether it comes from an outside source or from Nexora itself.
 * The filters offer only what the records hold; nothing is summarised.
 */
export function EvidenceView({ focus }: { focus: EvidenceFocus | null }) {
  const { runId } = usePlan();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState<OriginFilter>("all");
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
  const counts = useMemo(() => {
    const external = records.filter((record) => recordOrigin(record) === "external").length;
    return { external, computed: records.length - external };
  }, [records]);
  // Offer the origin filter only when the run holds records of both kinds.
  const showOrigin = counts.external > 0 && counts.computed > 0;
  const activeOrigin: OriginFilter = showOrigin ? origin : "all";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter(
      (record) =>
        (activeOrigin === "all" || recordOrigin(record) === activeOrigin) &&
        (!needle ||
          [record.claim, record.source_name, record.publisher, record.source_id].some((text) =>
            text.toLowerCase().includes(needle),
          )),
    );
  }, [records, query, activeOrigin]);
  const groups = useMemo(() => {
    const map = new Map<string, Evidence[]>();
    for (const record of filtered) map.set(record.source_name, [...(map.get(record.source_name) ?? []), record]);
    return [...map.entries()];
  }, [filtered]);
  const opened = focus ? (records.find((record) => record.source_id === focus.record) ?? null) : null;
  const sourceCount = new Set(records.map((r) => r.source_name)).size;

  if (!runId) {
    return (
      <div className={shared.page}>
        <h1 className={shared.title}>Evidence</h1>
        <div className={shared.empty}>
          <p className={shared.emptyLead}>No analysis has gathered evidence yet.</p>
          <p className={shared.muted}>
            {focus
              ? "Records belong to an analysis started in this tab. Start one, then open a figure's evidence again."
              : "Evidence appears here once the agents of an analysis you started have run."}
          </p>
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
            ? `${records.length} record${records.length === 1 ? "" : "s"} from ${sourceCount} source${sourceCount === 1 ? "" : "s"}.`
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

      {focus && current?.status === "ready" ? (
        opened ? (
          <section className={styles.focus} aria-labelledby={focus.from ? "focus-lead focus-title" : "focus-title"}>
            {focus.from ? (
              <p id="focus-lead" className={shared.label}>
                The evidence for
              </p>
            ) : null}
            <h2 id="focus-title" className={styles.focusTitle}>
              {focus.from ? sentenceCase(focus.from) : "The record you opened"}
            </h2>
            <p className={styles.focusSource}>{opened.source_name}</p>
            <RecordDetail record={opened} />
            <p className={shared.help}>Every record of the run follows, grouped by source.</p>
          </section>
        ) : (
          <div className={styles.focusMissing} role="status">
            <p className={shared.emptyLead}>This run has no record {focus.record}.</p>
            <p className={shared.muted}>
              {focus.from ? `It was opened from “${focus.from}”. ` : ""}Every record the run returned is listed below.
            </p>
          </div>
        )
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
          <div className={styles.controls}>
            {showOrigin ? (
              <fieldset className={styles.origin}>
                <legend className={shared.label}>Show</legend>
                <div className={styles.originOptions}>
                  {(
                    [
                      ["all", `All records (${records.length})`],
                      ["external", `${ORIGIN_LABEL.external} (${counts.external})`],
                      ["computed", `${ORIGIN_LABEL.computed} (${counts.computed})`],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className={styles.originOption}>
                      <input
                        type="radio"
                        name="evidence-origin"
                        value={value}
                        checked={activeOrigin === value}
                        onChange={() => setOrigin(value)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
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
          </div>

          <div className={styles.groups}>
            {groups.map(([source, items]) => (
              <section key={source} className={shared.section} aria-label={source} data-reveal="up">
                <h2 className={styles.groupTitle}>
                  {source} <span className={styles.groupCount}>{items.length}</span>
                </h2>
                <ul className={styles.records}>
                  {items.map((record) => (
                    <li
                      key={record.source_id}
                      className={styles.record}
                      data-opened={opened?.source_id === record.source_id ? "" : undefined}
                    >
                      {opened?.source_id === record.source_id ? (
                        <p className={styles.openedNote}>The record you opened</p>
                      ) : null}
                      <RecordDetail record={record} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groups.length === 0 ? (
              <p className={shared.muted}>
                {query.trim() ? `No record matches “${query}”.` : "No record of this kind."}
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      <p className={shared.small}>Decision support only. Not regulated financial advice.</p>
    </Reveal>
  );
}

/** "the 1-year value at risk" → "The 1-year value at risk", for the heading. */
function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** One record, every field the API returned; a missing field is named as missing. */
function RecordDetail({ record }: { record: Evidence }) {
  const origin = recordOrigin(record);
  const synthetic = isSyntheticSymbol(record.source_id) || isSyntheticSymbol(record.publisher);
  return (
    <>
      <p className={styles.claim}>{record.claim}</p>
      <dl className={styles.recordMeta}>
        <div>
          <dt>Origin</dt>
          <dd>
            <Tag kind={origin === "external" ? "evidence" : "model"}>{ORIGIN_LABEL[origin]}</Tag>
            {synthetic ? (
              <>
                {" "}
                <Tag kind="provisional">Synthetic data</Tag>
              </>
            ) : null}
          </dd>
        </div>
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
                Open the source<span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            ) : (
              "None: produced by Nexora"
            )}
          </dd>
        </div>
      </dl>
      {isNewsEvidence(record) ? <NewsDataCredit /> : null}
      <p className={`${styles.sourceId} mono`}>{record.source_id}</p>
    </>
  );
}
