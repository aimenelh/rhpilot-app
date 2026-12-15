"use client";

import { useEffect, useState } from "react";
import { Art } from "./atelier/Studio";
import { Montpellier } from "./pilot/Montpellier";
import "./auth/access.css";
import { useRouter } from "next/navigation";

const POLL_INTERVAL_MS = 2500;
const MAX_AUTO_RETRIES = 20; // ~50 secondes avant de proposer un geste manuel

export function InitializingScreen() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (attempt >= MAX_AUTO_RETRIES) return;
    const timeout = setTimeout(() => {
      setAttempt((a) => a + 1);
      router.refresh();
    }, POLL_INTERVAL_MS);
    return () => clearTimeout(timeout);
  }, [attempt, router]);

  const tookLong = attempt >= MAX_AUTO_RETRIES;

  return (
    <main role="status" className="accessOpening">
      <Art asset="/pilot/signature.svg" width={120} />
      <h1>
        {tookLong ? "Cela prend un peu de temps" : "Préparation de votre espace"}
        <em>.</em>
      </h1>
      <Montpellier />
      {tookLong && (
        <button
          type="button"
          onClick={() => {
            setAttempt(0);
            router.refresh();
          }}
          className="text-sm font-medium text-brand-primary hover:underline"
        >
          Réessayer
        </button>
      )}
    </main>
  );
}
