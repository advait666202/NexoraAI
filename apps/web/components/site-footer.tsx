import { ApiStatus } from "./api-status";
import styles from "./site-chrome.module.css";

/** On every page. The disclaimer wording is fixed: do not paraphrase it. */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.bar}>
        <p className={styles.disclaimer}>Decision support only. Not regulated financial advice.</p>
        <ApiStatus />
      </div>
    </footer>
  );
}
