"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { USE_MOCKS } from "@/lib/api/mode";
import { formatAmount } from "@/lib/format";
import { goalTypeCopy } from "@/lib/goal-types";
import { setMotionPaused, useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import { usePlan } from "@/lib/plan-context";
import { setTheme, useTheme } from "@/lib/theme";
import { ReplayIntroButton } from "@/components/ident/replay-intro-button";
import { ApiStatus } from "./api-status";
import styles from "./shell.module.css";

/** Event the Ask Nexora launcher listens for, so other controls can open it. */
export const OPEN_ADVISOR_EVENT = "nexora:open-advisor";

const PAGES = [
  { href: "/", label: "Home" },
  { href: "/setup", label: "Set up your goal" },
  { href: "/analysis", label: "Analysis" },
  { href: "/review", label: "Review" },
  { href: "/report", label: "Report" },
  { href: "/evidence", label: "Evidence" },
  { href: "/dashboard", label: "Dashboard" },
];

/**
 * The control sidebar: the plan in this tab, where to go, display switches, the assistant and
 * where the data comes from. Toggled from the header or with Ctrl + \ ; Escape closes it and
 * returns focus to the toggle. It slides over the page without blocking it, and holds nothing
 * in storage.
 */
export function ControlSidebar() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pathname = usePathname();
  const plan = usePlan();
  const theme = useTheme();
  const paused = useMotionPaused();
  const reduced = useReducedMotion();

  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) toggleRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "\\") {
        event.preventDefault();
        setOpen((value) => !value);
      } else if (event.key === "Escape" && openRef.current) {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open]);

  const goal = plan.goal;
  const copy = goal ? goalTypeCopy(goal.goal_type) : null;

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className={styles.sidebarToggle}
        aria-expanded={open}
        aria-controls="control-sidebar"
        aria-keyshortcuts="Control+Backslash"
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.sidebarIcon}>
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6 2.5v11" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        <span className={styles.sidebarToggleLabel}>Controls</span>
      </button>

      <aside
        id="control-sidebar"
        className={styles.sidebar}
        data-open={open ? "" : undefined}
        aria-labelledby="control-sidebar-title"
        inert={!open}
      >
        <div className={styles.sidebarHead}>
          <h2 id="control-sidebar-title" ref={headingRef} tabIndex={-1}>
            Controls
          </h2>
          <button type="button" className={styles.sidebarClose} onClick={() => close(true)}>
            <span aria-hidden="true">×</span>
            <span className="visually-hidden">Close controls</span>
          </button>
        </div>
        <p className={styles.sidebarHint}>
          Open or close with <kbd>Ctrl</kbd> + <kbd>\</kbd>
        </p>

        <section className={styles.sidebarGroup} aria-labelledby="sb-plan">
          <h3 id="sb-plan">Your plan</h3>
          {goal ? (
            <div className={styles.sidebarPlan}>
              <p className={styles.sidebarPlanType}>{copy?.label ?? "Savings goal"}</p>
              <p className={`${styles.sidebarPlanGoal} num`}>
                {formatAmount(goal.target_amount)} AED in {goal.years} years
              </p>
              <dl>
                <div>
                  <dt>Today</dt>
                  <dd className="num">{formatAmount(goal.current_savings)}</dd>
                </div>
                <div>
                  <dt>Monthly</dt>
                  <dd className="num">{formatAmount(goal.monthly_saving)}</dd>
                </div>
              </dl>
              <div className={styles.sidebarActions}>
                <Link href="/setup" onClick={() => close(false)}>
                  Edit goal
                </Link>
                <Link href="/dashboard" onClick={() => close(false)}>
                  Open the plan
                </Link>
                {plan.runId ? (
                  <>
                    <Link href="/analysis" onClick={() => close(false)}>
                      Follow the analysis
                    </Link>
                    <Link href="/review" onClick={() => close(false)}>
                      Your review
                    </Link>
                  </>
                ) : null}
              </div>
            </div>
          ) : (
            <div className={styles.sidebarPlan}>
              <p className={styles.sidebarMuted}>No goal set in this tab yet.</p>
              <div className={styles.sidebarActions}>
                <Link href="/setup" onClick={() => close(false)}>
                  Set up your goal
                </Link>
              </div>
            </div>
          )}
        </section>

        <nav className={styles.sidebarGroup} aria-labelledby="sb-go">
          <h3 id="sb-go">Go to</h3>
          <ul className={styles.sidebarLinks}>
            {PAGES.map((page) => (
              <li key={page.href}>
                <Link
                  href={page.href}
                  aria-current={pathname === page.href ? "page" : undefined}
                  onClick={() => close(false)}
                >
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section className={styles.sidebarGroup} aria-labelledby="sb-display">
          <h3 id="sb-display">Display</h3>
          <button
            type="button"
            role="switch"
            aria-checked={theme === "dark"}
            className={styles.switchRow}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <span>Dark theme</span>
            <span className={styles.switch} aria-hidden="true" />
          </button>
          {reduced ? (
            <p className={styles.sidebarMuted}>Motion is off: your system asks for reduced motion.</p>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={!paused}
              className={styles.switchRow}
              onClick={() => setMotionPaused(!paused)}
            >
              <span>Motion</span>
              <span className={styles.switch} aria-hidden="true" />
            </button>
          )}
        </section>

        <section className={styles.sidebarGroup} aria-labelledby="sb-assistant">
          <h3 id="sb-assistant">Assistant</h3>
          <button
            type="button"
            className={styles.sidebarButton}
            onClick={() => {
              close(false);
              window.dispatchEvent(new Event(OPEN_ADVISOR_EVENT));
            }}
          >
            Ask Nexora
          </button>
        </section>

        <section className={styles.sidebarGroup} aria-labelledby="sb-about">
          <h3 id="sb-about">About Nexora</h3>
          <p className={styles.sidebarMuted}>The launch introduction: about eight seconds, with sound off until you turn it on.</p>
          {/* Focus goes back to the Controls toggle, so it returns there when the film closes. */}
          <ReplayIntroButton className={styles.sidebarButton} onBeforeReplay={() => close(true)} />
        </section>

        <section className={styles.sidebarGroup} aria-labelledby="sb-data">
          <h3 id="sb-data">Data</h3>
          <p className={styles.sidebarData}>
            {USE_MOCKS ? (
              <>
                <strong>Mock data.</strong> Fixed figures for one example goal. Turn mocks off to use
                the Python engine.
              </>
            ) : (
              <>
                <strong>Live API.</strong> Every figure comes from the Python engine (TVM and Monte
                Carlo).
              </>
            )}
          </p>
          <ApiStatus />
        </section>

        <p className={styles.sidebarDisclaimer}>Decision support only. Not regulated financial advice.</p>
      </aside>
    </>
  );
}
