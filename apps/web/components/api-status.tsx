"use client";

import { useEffect, useState } from "react";
import { api, isAbort } from "@/lib/api/client";
import styles from "./site-chrome.module.css";

type Status = { state: "checking" } | { state: "ok"; version: string } | { state: "down" };

/** GET /api/v1/health, kept from the starter so the web-to-api link stays visible. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>({ state: "checking" });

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
  }, []);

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
