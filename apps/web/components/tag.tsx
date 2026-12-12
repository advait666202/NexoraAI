import styles from "./tag.module.css";

/**
 * The semantic vocabulary from DESIGN.md. Colour is never the only signal: every tag
 * carries its word, so the meaning survives greyscale, high contrast and screen readers.
 */
export type TagKind = "fact" | "assumption" | "estimate" | "provisional" | "stale" | "error";

export function Tag({ kind, children }: { kind: TagKind; children: React.ReactNode }) {
  return (
    <span className={styles.tag} data-kind={kind}>
      {children}
    </span>
  );
}
