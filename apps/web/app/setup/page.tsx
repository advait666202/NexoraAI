import type { Metadata } from "next";
import { SetupWorkspace } from "./_components/setup-workspace";
import styles from "./setup.module.css";

export const metadata: Metadata = { title: "Set up your savings goal" };

export default function SetupPage() {
  return (
    <div className={styles.page}>
      <SetupWorkspace />
    </div>
  );
}
