import type { Metadata } from "next";
import Link from "next/link";
import { ChoiceCard } from "./_home/choice-card";
import { HeroDots } from "./_home/hero-dots";
import { StepSequence } from "./_home/step-sequence";
import { AGENTS } from "@/lib/workflow";
import styles from "./_home/home.module.css";

export const metadata: Metadata = {
  title: { absolute: "Nexora AI: decide with the evidence in view" },
  description:
    "Nexora's agents gather evidence, test your savings plan and challenge the result. You make the final decision. Decision support only.",
};

/** Answers drawn from the tech stack document; nothing here is a performance claim. */
const FAQ = [
  {
    q: "Does Nexora invest or move my money?",
    a: "No. There is no broker connection and no order endpoint anywhere in Nexora. It prepares a plan and the evidence behind it; you decide what to do.",
  },
  {
    q: "Where do the figures come from?",
    a: "Every number comes from Nexora's tested calculation engine: time value of money and a seeded Monte Carlo simulation. Language models read, summarise and explain, but never produce a figure.",
  },
  {
    q: "Where does the evidence come from?",
    a: "From Bayanat, the UAE government open data portal: exchange prices from ADX and DFM, regulator records from the SCA, and economic series. Every fact is saved with its source, its link and the time it was retrieved.",
  },
  {
    q: "What happens when data is out of date?",
    a: "A quality gate checks dates, currency, missing values and licence notes before any analysis runs, and the critic re-checks freshness. Out-of-date data is marked as such, never shown as current.",
  },
  {
    q: "Who makes the final decision?",
    a: "You do. The analysis pauses for your review, and nothing is approved until you approve it. You can also ask for changes.",
  },
  {
    q: "Is this financial advice?",
    a: "No. Nexora is decision support only. It is not regulated financial advice.",
  },
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <h1 id="hero-title" className={styles.heroTitle}>
          Decide with the evidence in view
        </h1>
        <p className={styles.heroLead}>
          Nexora&apos;s agents gather <strong>evidence</strong>, test your <strong>savings plan</strong> and
          challenge the result. <strong>You make the final decision.</strong>
        </p>
        <div className={styles.actions}>
          <Link href="/setup" className={styles.primary}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
          <a href="#how" className={styles.secondary}>
            See how it works <span aria-hidden="true">↓</span>
          </a>
        </div>
        <HeroDots />
      </section>

      <section className={styles.statementSection} aria-label="What Nexora shows you">
        <p className={styles.statement}>
          Most savings plans rest on guesses. Nexora shows what it <strong>knows</strong>, what it{" "}
          <strong>assumes</strong>, and what <strong>you are deciding</strong>.
        </p>
      </section>

      <section id="how" className={styles.section} aria-labelledby="how-title">
        <div className={styles.sectionHead}>
          <h2 id="how-title" className={styles.sectionTitle}>
            How Nexora works
          </h2>
          <p className={styles.sectionLead}>
            Nine steps from your goal to a plan you can check, each one visible while it runs.
          </p>
        </div>
        <StepSequence />
      </section>

      <section className={styles.section} aria-labelledby="agents-title">
        <div className={styles.sectionHead}>
          <h2 id="agents-title" className={styles.sectionTitle}>
            Seven agents, one shared state
          </h2>
          <p className={styles.sectionLead}>
            An orchestrator runs each agent, merges its output into one typed state, and allows at
            most one revision.
          </p>
        </div>
        <ul className={styles.agentGrid}>
          {AGENTS.map((agent) => (
            <li key={agent.name} className={styles.agentCard}>
              <p className={styles.agentGroup}>{agent.group}</p>
              <h3 className={styles.agentName}>{agent.name}</h3>
              <p className={styles.agentRole}>{agent.role}</p>
              <p className={styles.agentOutput}>
                Returns <code className="mono">{agent.output}</code>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="start-title">
        <div className={styles.sectionHead}>
          <h2 id="start-title" className={styles.sectionTitle}>
            Where do you want to start?
          </h2>
        </div>
        <div className={styles.choiceGrid}>
          <ChoiceCard href="/setup" title="Set up a savings goal" shape="goal" />
          <ChoiceCard href="/dashboard" title="Open your plan" shape="plan" />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="faq-title">
        <div className={styles.sectionHead}>
          <h2 id="faq-title" className={styles.sectionTitle}>
            Questions about Nexora
          </h2>
        </div>
        <div className={styles.faq}>
          {FAQ.map((item) => (
            <details key={item.q} className={styles.faqItem}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.closing} aria-labelledby="closing-title">
        <h2 id="closing-title" className={styles.closingTitle}>
          See the plan, then decide.
        </h2>
        <div className={styles.actions}>
          <Link href="/setup" className={styles.primary}>
            Set up your goal <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
