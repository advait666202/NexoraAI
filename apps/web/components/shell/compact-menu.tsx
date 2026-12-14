"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { NavList } from "./nav-list";
import styles from "./shell.module.css";

/**
 * The narrow-screen menu: a native disclosure, closed again when a destination is chosen
 * (the route changes), on Escape, or on a click outside it. Without this it stayed open over
 * the next page.
 */
export function CompactMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const menu = ref.current;
      if (event.key !== "Escape" || !menu?.open) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const menu = ref.current;
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details ref={ref} className={styles.menu}>
      <summary className={styles.menuButton}>Menu</summary>
      <nav className={styles.menuPanel} aria-label="Product areas">
        <NavList />
      </nav>
    </details>
  );
}
