"use client";

import Link from "next/link";
import { DotField } from "@/components/dots/dot-field";
import { goalTarget, stageIcons } from "@/components/dots/shapes";
import styles from "./home.module.css";

/** A large choice card: a dot illustration above, the title and an arrow below. */
export function ChoiceCard({ href, title, shape }: { href: string; title: string; shape: "goal" | "plan" }) {
  return (
    <Link href={href} className={styles.choice}>
      <span className={styles.choiceVisual}>
        <DotField shape={shape === "goal" ? goalTarget : stageIcons.portfolio} shapeKey={shape} cell={8} />
      </span>
      <span className={styles.choiceFoot}>
        <span className={styles.choiceTitle}>{title}</span>
        <span aria-hidden="true" className={styles.choiceArrow}>
          →
        </span>
      </span>
    </Link>
  );
}
