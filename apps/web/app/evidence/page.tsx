import type { Metadata } from "next";
import { Suspense } from "react";
import { EvidenceFromUrl, EvidenceView } from "./_components/evidence-view";

export const metadata: Metadata = { title: "Evidence" };

/**
 * The page is prerendered without a record in focus; the record named in the URL
 * (?record=…&from=…) is read in the browser, inside the Suspense boundary that
 * useSearchParams needs (node_modules/next/dist/docs, use-search-params.md).
 */
export default function EvidencePage() {
  return (
    <Suspense fallback={<EvidenceView focus={null} />}>
      <EvidenceFromUrl />
    </Suspense>
  );
}
