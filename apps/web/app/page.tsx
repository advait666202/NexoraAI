import type { Metadata } from "next";
import Link from "next/link";
import { Scene } from "@/components/dots/scene";
import { Reveal } from "@/components/motion/reveal";
import { SplitWords } from "@/components/motion/split-words";
import { AGENTS } from "@/lib/workflow";
import { ChoiceCard } from "./_home/choice-card";
import { EvidenceLens } from "./_home/evidence-lens";
import { Facts } from "./_home/facts";
import { Hero } from "./_home/hero";
import { Statement } from "./_home/statement";
import { StepSequence } from "./_home/step-sequence";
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
    a: "Bayanat, the UAE government open data portal, is the planned source, but it has no open ADX or DFM price feed. So today the price history is one synthetic series, labelled as synthetic wherever its figures appear; UAE inflation comes from the World Bank; and news headlines come from NewsData.io when that source is switched on. Every fact is saved with its source, its link when it has one, and the time it was retrieved.",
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
      <Hero />

      <Reveal>
        <section className={styles.statementSection} aria-label="What Nexora shows you">
          <Statement />
          <EvidenceLens />
        </section>

        <section className={styles.factsSection} aria-label="How Nexora is built">
          <Facts />
        </section>

        <section id="how" className={styles.section} aria-labelledby="how-title">
          <div className={styles.sectionHead}>
            <h2 id="how-title" className={styles.sectionTitle} data-reveal="words">
              <SplitWords text="How Nexora works" />
            </h2>
            <p className={styles.sectionLead} data-reveal="up" data-delay="0.15">
              Nine steps from your goal to a plan you can check, each one visible while it runs.
            </p>
          </div>
          <StepSequence />
        </section>

        <section className={styles.section} aria-labelledby="agents-title">
          <div className={styles.sectionHead}>
            <h2 id="agents-title" className={styles.sectionTitle} data-reveal="words">
              <SplitWords text="Seven agents, one shared state" />
            </h2>
            <p className={styles.sectionLead} data-reveal="up" data-delay="0.15">
              An orchestrator runs each agent, merges its output into one typed state, and allows at
              most one revision.
            </p>
          </div>
          <div className={styles.networkBand}>
            <Scene name="agentNetwork" cell={9} intro="converge" introDuration={1.6} interactive />
          </div>
          <ul className={styles.agentGrid} data-reveal="items">
            {AGENTS.map((agent) => (
              <li key={agent.name} className={styles.agentCard} data-item="">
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
            <h2 id="start-title" className={styles.sectionTitle} data-reveal="words">
              <SplitWords text="Where do you want to start?" />
            </h2>
          </div>
          <div className={styles.choiceGrid} data-reveal="items">
            <ChoiceCard
              href="/setup"
              title="Set up a savings goal"
              line="Five questions, then a quick preview from the engine."
              shape="goal"
            />
            <ChoiceCard
              href="/dashboard"
              title="Open your plan"
              line="The estimate, how it is built, and its assumptions."
              shape="plan"
            />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="faq-title">
          <div className={styles.sectionHead}>
            <h2 id="faq-title" className={styles.sectionTitle} data-reveal="words">
              <SplitWords text="Questions about Nexora" />
            </h2>
          </div>
          <div className={styles.faq} data-reveal="items">
            {FAQ.map((item) => (
              <details key={item.q} className={styles.faqItem} data-item="">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <h2 id="closing-title" className={styles.closingTitle} data-reveal="words">
            <SplitWords text="See the plan, then decide." />
          </h2>
          <div className={styles.actions} data-reveal="up" data-delay="0.25">
            <Link href="/setup" className={styles.primary}>
              Set up your goal <span aria-hidden="true" className={styles.arrow}>→</span>
            </Link>
          </div>
          <div className={styles.terrainBand}>
            <Scene name="decisionTerrain" cell={9} intro="rise" introDuration={1.4} interactive />
          </div>
        </section>
      </Reveal>
    </div>
  );
}
