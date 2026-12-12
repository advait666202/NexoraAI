"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DESTINATIONS } from "./destinations";
import styles from "./shell.module.css";

/**
 * The six destinations. The current one is marked by a filled square and weight as well as
 * colour (design.md 6.1). Areas not built yet are listed but are not links.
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
                <span className={styles.navMarker} aria-hidden="true" />
                <span>{destination.label}</span>
                <span className={styles.navNote}>
                  Not yet<span className="visually-hidden"> available</span>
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
              <span className={styles.navMarker} aria-hidden="true" />
              <span>{destination.label}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
