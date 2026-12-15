"use client";
import { useEffect, useRef } from "react";
import { pilotExperience } from "./experience";
import type { Section } from "./PilotSite";
export function PilotController({ section }: { section: Section }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = ref.current?.closest<HTMLElement>(".pilot-seven");
    if (!root) return;
    // Strict Mode and Next can remount a route without replacing its DOM.
    let mounted = true;
    let off: (() => void) | undefined;
    queueMicrotask(() => {
      if (mounted) off = pilotExperience(root, section);
    });
    return () => {
      mounted = false;
      off?.();
    };
  }, [section]);
  return <span hidden ref={ref} />;
}
