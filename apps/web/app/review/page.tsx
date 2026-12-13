import type { Metadata } from "next";
import { ReviewView } from "./_components/review-view";

export const metadata: Metadata = { title: "Your review" };

export default function ReviewPage() {
  return <ReviewView />;
}
