import { redirect } from "next/navigation";

// Setup is the first screen built. The Dashboard will take over this route when its
// requirements are approved.
export default function Home() {
  redirect("/setup");
}
