import type { ReactNode } from "react";
import { pilotExperience } from "./experience";
import { core, footer, prepaint } from "./template";
import { PilotController } from "./PilotController";
import "./site.css";
import "../espace/portal.css";
import "./mobile.css";

export type Section =
  | ""
  | "services"
  | "espace-salarie"
  | "gestion-paie"
  | "tarifs"
  | "tutoriels"
  | "ressources"
  | "questions"
  | "a-propos"
  | "securite"
  | "contact";

export function PilotSite({ section = "", children }: { section?: Section; children?: ReactNode }) {
  // Only the trusted, fixed template and the initial demo records are rendered here.
  const html = pilotExperience(null, section, core);
  return (
    <div id="top" className={section ? "pilot-seven publicSite" : "pilot-seven"} suppressHydrationWarning>
      {!section && <script dangerouslySetInnerHTML={{ __html: prepaint }} />}
      <div data-v7-content dangerouslySetInnerHTML={{ __html: html }} />
      {children && <div className="outside pilot-native">{children}</div>}
      <div data-v7-footer dangerouslySetInnerHTML={{ __html: footer }} />
      <PilotController section={section} />
    </div>
  );
}
