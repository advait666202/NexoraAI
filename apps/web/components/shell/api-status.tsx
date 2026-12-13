"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, isAbort } from "@/lib/api/client";
import styles from "./shell.module.css";

type Status = { state: "checking" } | { state: "ok"; version: string } | { state: "down" };

/** Re-check this often while the tab is visible, so the footer never shows a stale "ok". */
const RECHECK_MS = 30_000;

/**
 * GET /api/v1/health, kept from the starter so the web-to-api link stays visible. Checked on
 * every page change and every 30 seconds while the tab is visible; the last answer stays on
 * screen while a new check runs.
 */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>({ state: "checking" });
  const pathname = usePathname();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) setTick((value) => value + 1);
    }, RECHECK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .getHealth(controller.signal)
      .then((health) =>
        setStatus(health.status === "ok" ? { state: "ok", version: health.version } : { state: "down" }),
      )
      .catch((error: unknown) => {
        if (!isAbort(error)) setStatus({ state: "down" });
      });
    return () => controller.abort();
  }, [pathname, tick]);

  return (
    <p className={styles.apiStatus} data-state={status.state} aria-live="polite">
      {status.state === "checking" && "API: checking"}
      {status.state === "ok" && (
        <>
          API: ok, version <span className="mono">{status.version}</span>
        </>
      )}
      {status.state === "down" && "API: unreachable"}
    </p>
  );
}
