import type { Metadata } from "next";
import { AnalysisView } from "./_components/analysis-view";

export const metadata: Metadata = { title: "Analysis" };

export default function AnalysisPage() {
  return <AnalysisView />;
}
