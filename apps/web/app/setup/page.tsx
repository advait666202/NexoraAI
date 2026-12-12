import type { Metadata } from "next";
import { SetupWorkspace } from "./_components/setup-workspace";
import styles from "./setup.module.css";

export const metadata: Metadata = { title: "Set up your goal" };

export default function SetupPage() {
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Set up your goal</h1>
        <p className={styles.lead}>
          Tell Nexora what you are saving for. You get a quick preview first. A full analysis by
          the agents starts only when you ask for it, and you make the final decision.
        </p>
      </header>
      <SetupWorkspace />
    </div>
  );
}
