import Link from "next/link";
import { USE_MOCKS } from "@/lib/api/mode";
import { PlanProvider } from "@/lib/plan-context";
import { Advisor } from "@/components/advisor/advisor";
import { LaunchIdent } from "@/components/ident/launch-ident";
import { ReplayIntroButton } from "@/components/ident/replay-intro-button";
import { ApiStatus } from "./api-status";
import { ControlSidebar } from "./control-sidebar";
import { MotionToggle } from "./motion-toggle";
import { NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";
import styles from "./shell.module.css";

const DISCLAIMER = "Decision support only. Not regulated financial advice.";

/** The four rules that hold everywhere (tech stack section 1; the agent workflow's guardrails). */
const GUARDRAILS = [
  "LLMs never do the maths",
  "No agent can trade",
  "Every figure is sourced",
  "A person approves",
];

/**
 * Interactive direction: a white top header (wordmark, destinations, mock badge, theme),
 * the content canvas, and a footer with the guardrails and the mandatory disclaimer. The
 * Ask Nexora launcher sits over every page and reads the same plan as the screens. The launch
 * introduction plays over the home page once per page load; the footer can replay it.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <PlanProvider>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerInner}>
            <Link href="/" className={styles.wordmark}>
              <span className={styles.mark} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Nexora AI
            </Link>

            <nav className={styles.nav} aria-label="Product areas">
              <NavList />
            </nav>

            <div className={styles.tools}>
              {USE_MOCKS ? (
                <p className={styles.mockBadge}>
                  Mock data<span className="visually-hidden">: figures are fixed examples, not live results</span>
                </p>
              ) : null}
              <ThemeToggle />
              <ControlSidebar />
              <details className={styles.menu}>
                <summary className={styles.menuButton}>Menu</summary>
                <nav className={styles.menuPanel} aria-label="Product areas">
                  <NavList />
                </nav>
              </details>
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className={styles.main}>
          {children}
        </main>

        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <ul className={styles.guardrails} aria-label="How Nexora works, always">
              {GUARDRAILS.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <p className={styles.disclaimer}>{DISCLAIMER}</p>
            <div className={styles.footerMeta}>
              <ApiStatus />
              <div className={styles.footerActions}>
                <ReplayIntroButton className={styles.motionToggle} />
                <MotionToggle />
              </div>
            </div>
          </div>
        </footer>
        <Advisor />
        <LaunchIdent />
      </div>
    </PlanProvider>
  );
}
