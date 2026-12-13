"use client";

import { setTheme, useTheme } from "@/lib/theme";
import styles from "./shell.module.css";

/**
 * Light and dark switch. A toggle button (aria-pressed) whose label names the state it
 * turns on; the icon is drawn SVG, never an emoji. The change is instant: no animated
 * theme sweep, because the user is waiting on it.
 */
export function ThemeToggle() {
  const theme = useTheme();
  const dark = theme === "dark";
  // Light is the default (interactive direction); this switch turns the dark theme on and off.
  return (
    <button
      type="button"
      className={styles.themeToggle}
      aria-pressed={dark}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className={styles.themeIcon}>
        {dark ? (
          // Crescent: currently dark.
          <path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3Z" fill="currentColor" />
        ) : (
          // Sun: currently light.
          <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <circle cx="8" cy="8" r="3" />
            <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
          </g>
        )}
      </svg>
      <span>Dark theme</span>
    </button>
  );
}
