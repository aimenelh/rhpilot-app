"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "../atelier/Studio";
import { TOUR_DONE_VALUE, TOUR_STORAGE_KEY, WELCOME_SEEN_KEY } from "@/lib/tourStorage";
import { COOKIE_CONSENT_EVENT, hasCookieConsentDecision } from "@/components/CookieConsent";
import { markDiscoveryTourCompleted } from "@/app/dashboard/tourActions";
const STORAGE_KEY = "rhpilot_discovery_tour_v1";
// Ancienne visite en surbrillance : quelqu'un qui l'a terminée ne revoit pas la nouvelle d'office.
const PREVIOUS_TOUR_KEY = "rhpilot_product_tour_v4";
export const START_TOUR_EVENT = "rhpilot:start-tour";

// Les liens et les libellés sont ceux du menu autorisé pour le compte.
type Destination = [string, string, IconName, string, boolean?];
const descriptions: Record<string, string> = {
  day: "Sélectionnez un jour de la semaine pour retrouver vos tâches. Les onglets séparent celles qui restent à faire de celles qui sont terminées.",
  timeline:
    "Suivez les étapes d’une embauche, d’une visite médicale ou d’un départ. Passez de la chronologie au tableau pour consulter les échéances.",
  people:
    "Recherchez un salarié par son nom. Ouvrez sa fiche pour retrouver ses informations, ses parcours et l’historique de son dossier.",
  calendar: "Choisissez une date pour consulter le détail des échéances du jour et ouvrir les dossiers concernés.",
  leave:
    "Ouvrez une demande pour vérifier les dates et les absences déjà prévues dans l’équipe avant de prendre une décision.",
  docs: "Retrouvez les pièces des dossiers salariés et ouvrez le document qui vous intéresse.",
  pay: "Choisissez le mois de paie pour retrouver les salariés concernés et ouvrir la saisie des variables.",
  copilot:
    "Retrouvez les tâches du jour ou recherchez un salarié. Les résultats renvoient directement aux dossiers que vous pouvez consulter.",
  settings: "Retrouvez les informations de votre entreprise et les réglages accessibles avec votre compte.",
  portal: "Vérifiez qui a déjà activé son accès. Ouvrez la fiche d’un salarié pour gérer son invitation.",
};
function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Le produit reste utilisable si le stockage navigateur est indisponible.
  }
}

export function DiscoveryTour({
  accessRole,
  destinations,
  completed,
}: {
  accessRole: string;
  destinations: Destination[];
  completed: boolean;
}) {
  const pathname = usePathname();
  const chapters = destinations.filter(([key]) => descriptions[key]);
  const total = chapters.length + 1;
  const [index, setIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = useCallback((at = 0) => {
    writeStorage(WELCOME_SEEN_KEY, "1");
    setIndex(at);
  }, []);

  // Ouverture : relance demandée, visite en cours, ou toute première connexion.
  useEffect(() => {
    if (!pathname?.startsWith("/dashboard")) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tour") === "1") {
      params.delete("tour");
      const query = params.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
      open(0);
      return;
    }
    // Déjà vue ou passée sur ce compte, depuis n'importe quel appareil.
    if (completed) {
      writeStorage(STORAGE_KEY, TOUR_DONE_VALUE);
      return;
    }
    const stored = readStorage(STORAGE_KEY);
    if (stored === TOUR_DONE_VALUE) return;
    if (readStorage(PREVIOUS_TOUR_KEY) === TOUR_DONE_VALUE || readStorage(TOUR_STORAGE_KEY) === TOUR_DONE_VALUE) {
      writeStorage(STORAGE_KEY, TOUR_DONE_VALUE);
      return;
    }
    const saved = stored === null ? NaN : Number(stored);
    if (Number.isInteger(saved) && saved > 0 && saved < total) {
      open(saved);
      return;
    }
    if (pathname === "/dashboard" && !readStorage(WELCOME_SEEN_KEY)) {
      // Première connexion : on attend la réponse au bandeau cookies, qui couvrirait sinon les boutons.
      if (hasCookieConsentDecision()) {
        open(0);
        return;
      }
      const onConsent = () => open(0);
      window.addEventListener(COOKIE_CONSENT_EVENT, onConsent, { once: true });
      return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onConsent);
    }
  }, [pathname, open, total, completed]);

  useEffect(() => {
    const onStart = () => open(0);
    window.addEventListener(START_TOUR_EVENT, onStart);
    return () => window.removeEventListener(START_TOUR_EVENT, onStart);
  }, [open]);

  const close = useCallback(() => {
    writeStorage(STORAGE_KEY, TOUR_DONE_VALUE);
    writeStorage(TOUR_STORAGE_KEY, TOUR_DONE_VALUE);
    void markDiscoveryTourCompleted().catch(() => undefined);
    setIndex(null);
  }, []);

  const go = useCallback(
    (next: number) => {
      if (index === null || next === index || next < 0 || next >= total) return;

      setIndex(next);
      writeStorage(STORAGE_KEY, String(next));
    },
    [index, total],
  );

  const visible = index !== null;
  const chapter = index === null ? null : chapters[index];
  const view = chapter?.[0];
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!visible || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [visible]);

  useEffect(() => {
    if (!view) return;
    const link = document.querySelector<HTMLElement>(`#rail [data-view="${view}"]`);
    if (!link) return;
    link.dataset.highlighted = "true";
    link.scrollIntoView({ block: "nearest", inline: "nearest" });
    return () => {
      delete link.dataset.highlighted;
    };
  }, [view]);

  if (index === null) return null;
  const isAdmin = accessRole === "OWNER" || accessRole === "ADMIN";
  return (
    <dialog
      className="studioTour"
      ref={dialogRef}
      aria-labelledby="discovery-title"
      aria-describedby="discovery-text"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        if (e.key === "ArrowLeft") go(index - 1);
      }}
    >
      <div>
        <header>
          <div className="tourTrail" aria-hidden="true">
            <div style={{ width: `${((index + 1) * 100) / total}%` }} />
          </div>
          <span>
            {index + 1} / {total}
          </span>
          <button type="button" onClick={close} aria-label="Fermer la visite">
            <Icon name="cross" />
          </button>
        </header>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="discovery-title">
            <Icon name={chapter?.[2] || "check"} /> {chapter?.[1] || "Par où commencer ?"}
          </h2>
          <p id="discovery-text">
            {chapter ? descriptions[chapter[0]] : "Vous pourrez revoir cette visite dans Aide et contact."}
          </p>
        </div>
        {chapter ? (
          chapter[3] !== pathname ? (
            <Link className="tourOpen" href={chapter[3]} onClick={close}>
              Ouvrir la rubrique <Icon name="arrow" />
            </Link>
          ) : null
        ) : (
          <div className="tourActions">
            {isAdmin ? (
              <>
                <Link href="/dashboard/employees/new" onClick={close}>
                  Ajouter un salarié <Icon name="right" />
                </Link>
                <Link href="/dashboard/employees/import" onClick={close}>
                  Importer un fichier <Icon name="right" />
                </Link>
                <Link href="/dashboard/team" onClick={close}>
                  Inviter l’équipe <Icon name="right" />
                </Link>
                <Link href="/dashboard/configuration" onClick={close}>
                  Vérifier les informations de l’entreprise <Icon name="right" />
                </Link>
              </>
            ) : null}
            <Link href="/dashboard/events" onClick={close}>
              Consulter les parcours <Icon name="right" />
            </Link>
          </div>
        )}
        <footer>
          {index === 0 ? (
            <button type="button" onClick={close}>
              Passer la visite
            </button>
          ) : (
            <button type="button" onClick={() => go(index - 1)}>
              <Icon name="left" />
              Précédent
            </button>
          )}
          <button type="button" className="tourNext" onClick={() => (chapter ? go(index + 1) : close())}>
            {chapter ? "Suivant" : "Terminer"} <Icon name={chapter ? "right" : "check"} />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
