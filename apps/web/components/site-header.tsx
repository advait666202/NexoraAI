import Link from "next/link";
import { USE_MOCKS } from "@/lib/api/mode";
import styles from "./site-chrome.module.css";

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href="/" className={styles.wordmark}>
          Nexora AI
        </Link>
        {USE_MOCKS ? (
          <p className={styles.mockBadge}>
            Mock data<span className="visually-hidden">: figures are fixed examples, not live results</span>
          </p>
        ) : null}
      </div>
    </header>
  );
}
