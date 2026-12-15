"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";


const STORAGE_KEY = "rhpilot.cookie-consent.v1";

type ConsentPreferences = {
  analytics: boolean;
  version: 1;
  updatedAt: string;
};

function readConsent(): ConsentPreferences | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentPreferences>;
    if (parsed.version !== 1 || typeof parsed.analytics !== "boolean") return null;
    return parsed as ConsentPreferences;
  } catch {
    return null;
  }
}

export const COOKIE_CONSENT_EVENT = "rhpilot:cookie-consent";

/** Le visiteur a-t-il déjà répondu au bandeau cookies ? */
export function hasCookieConsentDecision(): boolean {
  return readConsent() !== null;
}

export function CookieConsent() {
  const pathname = usePathname();
  const [reopened, setReopened] = useState(false);
  const [ready, setReady] = useState(false);
  const [consent, setConsent] = useState<ConsentPreferences | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [analyticsChoice, setAnalyticsChoice] = useState(false);

  useEffect(() => {
    const saved = readConsent();
    setConsent(saved);
    setAnalyticsChoice(saved?.analytics ?? false);
    setReady(true);
    const reopen = () => { setReopened(true); setCustomizing(true); };
    window.addEventListener("rhpilot:manage-cookies", reopen);
    return () => window.removeEventListener("rhpilot:manage-cookies", reopen);
  }, []);

  function saveConsent(analytics: boolean) {
    const next: ConsentPreferences = {
      analytics,
      version: 1,
      updatedAt: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Le choix reste appliqué pour la session même si le stockage est indisponible.
    }

    setReopened(false);
    setConsent(next);
    setAnalyticsChoice(analytics);
    setCustomizing(false);
    // La visite de découverte attend ce choix pour ne pas s'ouvrir sous le bandeau.
    window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
  }

  // La campagne immersive ne charge pas la mesure d’audience.
  if (pathname === "/telephone" || (ready && /^(www\.)?letelephonedeclaire\.(fr|com)$/.test(window.location.hostname))) return null;

  return (
    <>
      {consent?.analytics ? <Analytics /> : null}

      {ready && (!consent || reopened) ? (
        <section
          role="dialog"
          aria-label="Choix des cookies"
          aria-describedby="rhpilot-cookie-description"
          className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-h-[88dvh] overflow-y-auto rounded-xl border border-surface-border bg-white px-5 py-4 shadow-elevated sm:inset-x-auto sm:right-6 sm:bottom-5 sm:w-[452px]">
          <h2 className="text-[1.65rem] font-medium leading-tight tracking-tight text-ink" style={{fontFamily:"var(--font-newsreader)"}}>Vos préférences de cookies</h2>
          <p id="rhpilot-cookie-description" className="mt-2 text-sm leading-5 text-ink-soft">
            Les cookies de connexion sont nécessaires. Avec votre accord, Vercel Analytics mesure la fréquentation sans cookie de mesure d’audience. Vous pouvez modifier ce choix en bas de page.
          </p>
          {customizing ? (
            <div className="mt-5 rounded-xl border border-surface-border bg-surface-subtle p-4">
              <div className="flex items-start justify-between gap-5 border-b border-surface-border pb-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Cookies nécessaires</p>
                  <p className="mt-1 text-xs leading-5 text-ink-soft">
                    Connexion, sécurité et fonctionnement essentiel de RH Pilot.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft">
                  Toujours actifs
                </span>
              </div>

              <div className="flex items-center justify-between gap-5 pt-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Mesure d’audience</p>
                  <p className="mt-1 text-xs leading-5 text-ink-soft">
                    Nous aide à comprendre les pages consultées et à améliorer le site.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={analyticsChoice}
                  onClick={() => setAnalyticsChoice((value) => !value)}
                  className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                    analyticsChoice
                      ? "border-brand-primary bg-brand-primary"
                      : "border-surface-border bg-white"
                  }`}
                >
                  <span
                    className={`absolute top-1 h-[18px] w-[18px] rounded-full bg-white shadow-card transition-transform ${
                      analyticsChoice ? "translate-x-[25px]" : "translate-x-1"
                    }`}
                  />
                  <span className="sr-only">Autoriser la mesure d’audience</span>
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <Link
                  href="/cookies"
                  className="text-xs font-medium text-ink-soft underline decoration-surface-border underline-offset-4 transition-colors hover:text-ink"
                >
                  En savoir plus
                </Link>
                <button
                  type="button"
                  onClick={() => saveConsent(analyticsChoice)}
                  className="min-h-[42px] rounded-md bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary-dark"
                >
                  Enregistrer mes choix
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => saveConsent(true)}
                  className="min-h-[46px] rounded-md bg-brand-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary-dark"
                >
                  Accepter
                </button>
                <button
                  type="button"
                  onClick={() => saveConsent(false)}
                  className="min-h-[46px] rounded-md border border-surface-border bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle"
                >
                  Refuser
                </button>
              </div>

              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setCustomizing(true)}
                  className="text-sm font-medium text-brand-primary underline decoration-brand-primary/35 underline-offset-4 transition-colors hover:text-brand-primary-dark"
                >
                  Personnaliser
                </button>
              </div>
            </>
          )}
        </section>
      ) : null}
    </>
  );
}
