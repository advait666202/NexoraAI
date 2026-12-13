import type { Metadata } from "next";
import { EvidenceView } from "./_components/evidence-view";

export const metadata: Metadata = { title: "Evidence" };

export default function EvidencePage() {
  return <EvidenceView />;
}
