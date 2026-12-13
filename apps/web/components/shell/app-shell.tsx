import Link from "next/link";
import { USE_MOCKS } from "@/lib/api/mode";
import { PlanProvider } from "@/lib/plan-context";
import { ApiStatus } from "./api-status";
import { NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";
import styles from "./shell.module.css";

const DISCLAIMER = "Decision support only. Not regulated financial advice.";

/**
 * design.md 5.2 and 6.1: navigation rail on desktop, a compact menu below 1200px, a quiet
 * top header, the content canvas, and the mandatory disclaimer on every page.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <div className={styles.railCell}>
        <nav className={styles.rail} aria-label="Product areas">
          <Link href="/" className={styles.wordmark}>
            Nexora AI
          </Link>
          <NavList />
        </nav>
      </div>

      <div className={styles.column}>
        <header className={styles.topbar}>
          <div className={styles.compactNav}>
            <Link href="/" className={styles.wordmark}>
              Nexora AI
            </Link>
            <details className={styles.menu}>
              <summary className={styles.menuButton}>Menu</summary>
              <nav className={styles.menuPanel} aria-label="Product areas">
                <NavList />
              </nav>
            </details>
          </div>
          <div className={styles.topbarTools}>
            {USE_MOCKS ? (
              <p className={styles.mockBadge}>
                Mock data<span className="visually-hidden">: figures are fixed examples, not live results</span>
              </p>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        <main id="main" tabIndex={-1} className={styles.main}>
          <PlanProvider>{children}</PlanProvider>
        </main>

        <footer className={styles.footer}>
          <p className={styles.disclaimer}>{DISCLAIMER}</p>
          <ApiStatus />
        </footer>
      </div>
    </div>
  );
}
