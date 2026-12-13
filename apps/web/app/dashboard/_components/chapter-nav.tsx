"use client";

import { useRef, useState } from "react";
import { ScrollTrigger, useGSAP } from "@/lib/gsap";
import styles from "../dashboard.module.css";

export interface Chapter {
  id: string;
  label: string;
}

/**
 * Wayfinding for the long page (apple-design: "where am I, where can I go"). Native scroll;
 * ScrollTrigger only reports which chapter holds the middle of the viewport.
 */
export function ChapterNav({ chapters }: { chapters: Chapter[] }) {
  const [active, setActive] = useState(chapters[0]?.id ?? "");
  const navRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      // Chapters live outside this nav, so they are looked up by id, not through the scope.
      const triggers = chapters.flatMap((chapter) => {
        const section = document.getElementById(chapter.id);
        if (!section) return [];
        return ScrollTrigger.create({
          trigger: section,
          start: "top 25%",
          end: "bottom 25%",
          onToggle: (self) => {
            if (self.isActive) setActive(chapter.id);
          },
          onLeaveBack: (self) => {
            if (chapter === chapters[0] && !self.isActive) setActive(chapter.id);
          },
        });
      });
      // After every re-measure, mark the chapter under the reading line; above the first
      // chapter, the first one is current.
      const sync = () => {
        const index = triggers.findIndex((trigger) => trigger.isActive);
        if (index >= 0) setActive(chapters[index].id);
        else if (triggers[0] && window.scrollY < triggers[0].start) setActive(chapters[0].id);
      };
      ScrollTrigger.addEventListener("refresh", sync);

      // Chapters grow when data arrives; re-measure so the reading line stays true.
      const container = document.getElementById(chapters[0]?.id ?? "")?.parentElement;
      let frame = 0;
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => ScrollTrigger.refresh());
      });
      if (container) observer.observe(container);
      return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        ScrollTrigger.removeEventListener("refresh", sync);
        triggers.forEach((trigger) => trigger.kill());
      };
    },
    { scope: navRef, dependencies: [chapters] },
  );

  return (
    <nav ref={navRef} className={styles.chapterNav} aria-label="On this page">
      <p className={styles.chapterNavTitle}>On this page</p>
      <ol>
        {chapters.map((chapter) => (
          <li key={chapter.id}>
            <a
              href={`#${chapter.id}`}
              className={styles.chapterLink}
              aria-current={active === chapter.id ? "location" : undefined}
            >
              <span className={styles.chapterMarker} aria-hidden="true" />
              {chapter.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
