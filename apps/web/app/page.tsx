"use client";

import { useEffect, useState } from "react";

type Health = { status: string; version: string };

// Bare starter: shows that the web service can reach the api service.
// Always call the relative path, so every Vercel preview uses its own backend.
export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/health")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Health>;
      })
      .then(setHealth)
      .catch((reason: unknown) => setError(String(reason)));
  }, []);

  let message = "checking…";
  if (error) message = `unreachable (${error})`;
  else if (health) message = `${health.status}, version ${health.version}`;

  return (
    <main>
      <h1>Nexora AI</h1>
      <p>API health: {message}</p>
    </main>
  );
}
