"use client";

import Link from "next/link";
import { DotField } from "@/components/dots/dot-field";
import { goalTarget, stageIcons } from "@/components/dots/shapes";
import styles from "./home.module.css";

/** A large choice card: a live dot scene that parts around the pointer, the title and an arrow. */
export function ChoiceCard({ href, title, line, shape }: { href: string; title: string; line: string; shape: "goal" | "plan" }) {
  return (
    <Link href={href} className={styles.choice} data-item="">
      <span className={styles.choiceVisual}>
        <DotField
          shape={shape === "goal" ? goalTarget : stageIcons.portfolio}
          shapeKey={shape}
          cell={8}
          intro="converge"
          interactive
        />
      </span>
      <span className={styles.choiceFoot}>
        <span className={styles.choiceText}>
          <span className={styles.choiceTitle}>{title}</span>
          <span className={styles.choiceLine}>{line}</span>
        </span>
        <span aria-hidden="true" className={styles.choiceArrow}>
          →
        </span>
      </span>
    </Link>
  );
}
