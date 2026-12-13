"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DESTINATIONS } from "./destinations";
import styles from "./shell.module.css";

/**
 * The six product areas. The current one sits on a filled pill (shape, not colour alone);
 * areas not built yet are listed with "Soon" and are not links.
 */
export function NavList() {
  const pathname = usePathname();

  return (
    <ol className={styles.navList}>
      {DESTINATIONS.map((destination) => {
        const current = pathname === destination.href || pathname.startsWith(`${destination.href}/`);
        if (!destination.available) {
          return (
            <li key={destination.href}>
              <span className={styles.navItem} data-state="unavailable">
                {destination.label}
                <span className={styles.navNote}>
                  Soon<span className="visually-hidden">: not available yet</span>
                </span>
              </span>
            </li>
          );
        }
        return (
          <li key={destination.href}>
            <Link
              href={destination.href}
              className={styles.navItem}
              data-state={current ? "current" : "available"}
              aria-current={current ? "page" : undefined}
            >
              {destination.label}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
