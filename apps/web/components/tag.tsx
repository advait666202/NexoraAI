import styles from "./tag.module.css";

/**
 * Provenance and state labels (design.md 2.0, sections 3.2 and 6.4). Every tag carries its word, so the
 * meaning never depends on colour.
 *
 * - input        User-provided input: entered or confirmed by the user.
 * - evidence     External evidence: supported by a source and a date.
 * - model        Model output: produced by the engine or an agent.
 * - assumption   An assumption supplied by the platform, not by the user.
 * - confirmed    A check the backend reports as passed (mint). Never "a good result".
 * - provisional  Uncertain, incomplete, or a field the API does not provide yet.
 * - stale        No longer matches its inputs or its freshness rule.
 * - alert        Failed validation, verified negative states and critical errors only.
 */
export type TagKind =
  | "input"
  | "evidence"
  | "model"
  | "assumption"
  | "confirmed"
  | "provisional"
  | "stale"
  | "alert";

export function Tag({ kind, children }: { kind: TagKind; children: React.ReactNode }) {
  return (
    <span className={styles.tag} data-kind={kind}>
      {children}
    </span>
  );
}
