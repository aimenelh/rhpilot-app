"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { Art } from "@/components/atelier/Studio";
import { Montpellier } from "@/components/pilot/Montpellier";
import { greetingFor } from "./greeting";
import "./access.css";
export function Arrival({ create = false }: { create?: boolean }) {
  const { user } = useUser();
  const [word, setWord] = useState("Bonjour");
  const router = useRouter(),
    active = useRef(router);
  active.current = router;
  useEffect(() => {
    setWord(greetingFor(new Date()));
    active.current.prefetch("/dashboard");
    const id = window.setTimeout(
      () => active.current.replace("/dashboard"),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : create ? 1050 : 600,
    );
    return () => window.clearTimeout(id);
  }, [create]);
  return (
    <main className={"accessOpening" + (create ? " forCreation" : "")} role="status">
      <Art asset="/pilot/signature.svg" width={120} />
      <h1>
        {create ? "Bienvenue" : word}
        {user?.firstName ? " " + user.firstName : ""}
        <em>.</em>
      </h1>
      <Montpellier />
    </main>
  );
}
