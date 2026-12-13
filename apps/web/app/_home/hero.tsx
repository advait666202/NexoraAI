"use client";

import Link from "next/link";
import { useRef } from "react";
import { DotField } from "@/components/dots/dot-field";
import { heroField } from "@/components/dots/shapes";
import { SplitWords } from "@/components/motion/split-words";
import { MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import { setMotionPaused, useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import styles from "./home.module.css";

/**
 * The Home intro. Timeline (choreograph skill):
 * | Element        | Role       | Starts | Duration | Motion                                   |
 * | Dot field      | Lead       | 0      | 1.5s     | dots converge from scatter; scene pulls in |
 * | Headline words | Lead       | 0.15s  | 1.15s    | rise from mask, 5deg to 0, blur to sharp  |
 * | Lead line      | Support    | 0.6s   | 1s       | 22px rise, blur to sharp                 |
 * | Actions        | Support    | 0.78s  | 0.9s     | 16px rise, 90ms apart                    |
 * | Pause control  | Decoration | 1.5s   | 0.6s     | fade only                                |
 * The header stays still. Everything is clickable as soon as it shows, and reduced motion
 * shows the finished page at once.
 */
export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const paused = useMotionPaused();
  const reduced = useReducedMotion();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        const q = gsap.utils.selector(ref);
        gsap
          .timeline({ defaults: { ease: "expo.out" } })
          .fromTo(
            q("[data-word]"),
            { yPercent: 112, rotate: 5, opacity: 0, filter: "blur(10px)" },
            {
              yPercent: 0,
              rotate: 0,
              opacity: 1,
              filter: "blur(0px)",
              duration: 1.15,
              stagger: { amount: 0.42, ease: "power2.out" },
              clearProps: "filter",
            },
            0.15,
          )
          .fromTo(
            q("[data-intro='lead']"),
            { y: 22, opacity: 0, filter: "blur(8px)" },
            { y: 0, opacity: 1, filter: "blur(0px)", duration: 1, clearProps: "filter" },
            0.6,
          )
          .fromTo(q("[data-intro='action']"), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.09, clearProps: "transform" }, 0.78)
          .fromTo(q("[data-intro='tool']"), { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power1.out" }, 1.5);
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <section ref={ref} className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroField}>
        <DotField shape={heroField} shapeKey="hero" cell={10} intro="converge" introDuration={1.5} interactive />
      </div>
      <div className={styles.heroInner}>
        <h1 id="hero-title" className={styles.heroTitle} data-intro-words="">
          <SplitWords text="Decide with the evidence in view" />
        </h1>
        <p className={styles.heroLead} data-intro="lead">
          Nexora&apos;s agents gather <strong>evidence</strong>, test your <strong>savings plan</strong> and
          challenge the result. <strong>You make the final decision.</strong>
        </p>
        <div className={styles.actions}>
          <Link href="/setup" className={styles.primary} data-intro="action">
            Set up your goal <span aria-hidden="true" className={styles.arrow}>→</span>
          </Link>
          <a href="#how" className={styles.secondary} data-intro="action">
            See how it works <span aria-hidden="true" className={styles.arrowDown}>↓</span>
          </a>
        </div>
      </div>
      {!reduced ? (
        <button
          type="button"
          className={`${styles.pause} ${styles.heroPause}`}
          data-intro="tool"
          aria-pressed={paused}
          onClick={() => setMotionPaused(!paused)}
        >
          {paused ? "Play motion" : "Pause motion"}
        </button>
      ) : null}
    </section>
  );
}
