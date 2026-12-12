import type { Metadata } from "next";
import { SetupWorkspace } from "./_components/setup-workspace";
import styles from "./setup.module.css";

export const metadata: Metadata = { title: "Set up your savings goal" };

export default function SetupPage() {
  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1>Set up your savings goal</h1>
        <p className={styles.purpose}>
          Enter your goal and where you stand today. Nexora shows a quick preview, then runs the full
          analysis only when you start it. You make the final decision.
        </p>
      </header>
      <SetupWorkspace />
    </div>
  );
}
