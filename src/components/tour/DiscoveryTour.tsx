"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "../atelier/Studio";
import { hasCookieConsentDecision, COOKIE_CONSENT_EVENT } from "../CookieConsent";
import { markDiscoveryTourCompleted, readDiscoveryProgress } from "@/app/dashboard/tourActions";
import { stopsFor, nextStep, type Progress } from "./guide";
export const START_TOUR_EVENT = "rhpilot:start-tour";
type Destination = [string, string, IconName, string, boolean?];
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
export function DiscoveryTour({
  accessRole,
  destinations,
  completed,
  account,
  company,
}: {
  accessRole: string;
  destinations: Destination[];
  completed: boolean;
  account: string;
  company: string;
}) {
  const router = useRouter(),
    pathname = usePathname(),
    params = useSearchParams(),
    query = params.toString();
  const key = "rhpilot:guide:2:" + account;
  const [current, change] = useState<string | null>(null),
    [small, minimize] = useState(false),
    [facts, setFacts] = useState<Progress | null>(null);
  const [visited, record] = useState<string[]>(
      () =>
        read(key + ":steps")
          ?.split(",")
          .filter(Boolean) || [],
    ),
    [list, expand] = useState(false);
  const admin = accessRole === "OWNER" || accessRole === "ADMIN";
  const steps = useMemo(
    () =>
      stopsFor(
        admin,
        destinations.map((d) => d[0]),
        facts,
      ),
    [admin, destinations, facts],
  );
  const index =
    current === "end"
      ? steps.length + 1
      : nextStep(
          steps.map((s) => s.key),
          current,
        );
  const step = steps[index - 1],
    visible = !!current,
    focus = useRef<HTMLElement>(null);
  const welcome = params.get("demarrage") === "1",
    replay = params.get("tour") === "1";
  const requested = useRef(false);
  useEffect(() => {
    function start() {
      const saved = read(key);
      const last = saved?.replace(/^pause:/, "");
      const next = last && last !== "done" && !welcome && !replay ? last : "start";
      change(next);
      minimize(false);
      expand(false);
      store(key, next);
    }
    const resume = start;
    window.addEventListener(START_TOUR_EVENT, resume);
    const saved = read(key);
    if (welcome || replay) {
      if (!requested.current) {
        requested.current = true;
        const url = new URL(location.href);
        url.searchParams.delete("tour");
        url.searchParams.delete("demarrage");
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
        store(key, "start");
        record([]);
        start();
      }
    } else {
      requested.current = false;
      if (!visible) {
        if (saved && saved !== "done") {
          change(saved.replace(/^pause:/, ""));
          minimize(saved.startsWith("pause:"));
        } else if (!completed && !saved && pathname === "/dashboard") {
          if (hasCookieConsentDecision()) start();
          else window.addEventListener(COOKIE_CONSENT_EVENT, start, { once: true });
        }
      }
    }
    return () => {
      window.removeEventListener(START_TOUR_EVENT, resume);
      window.removeEventListener(COOKIE_CONSENT_EVENT, start);
    };
  }, [key, welcome, replay, completed, pathname, visible]);
  useEffect(() => {
    if (!visible || small) return;
    let ignore = false;
    readDiscoveryProgress()
      .then((p) => {
        if (!ignore) setFacts(p);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [pathname, query, visible, small, current]);
  useEffect(() => {
    store(key + ":steps", visited.join(","));
  }, [key, visited]);
  const matches = step && pathname === step.link.split(/[?#]/)[0];
  useEffect(() => {
    if (!visible || small || !step) return;
    const nav = document.querySelector<HTMLElement>(`#rail [data-view="${step.destination}"]`);
    const hint = matches && step.hint ? document.querySelector<HTMLElement>("#workspace-main " + step.hint) : null;
    if (nav) nav.dataset.highlighted = "true";
    if (hint) hint.dataset.guideTarget = "true";
    const mark = (event: Event) => {
      if (!step.observe || !(event.target instanceof Element) || !event.target.closest(".liveView,.legacySurface"))
        return;
      if (matches && event.target.closest(step.observe))
        record((old) => (old.includes(step.key) ? old : [...old, step.key]));
    };
    document.addEventListener("click", mark);
    document.addEventListener("change", mark);
    document.addEventListener("input", mark);
    return () => {
      if (nav) delete nav.dataset.highlighted;
      if (hint) delete hint.dataset.guideTarget;
      document.removeEventListener("click", mark);
      document.removeEventListener("change", mark);
      document.removeEventListener("input", mark);
    };
  }, [step, matches, visible, small, pathname, query]);
  function go(i: number) {
    const next = i === 0 ? "start" : (steps[i - 1]?.key ?? "end");
    change(next);
    minimize(false);
    expand(false);
    store(key, next);
    focus.current?.scrollIntoView({ block: "nearest" });
  }
  function pause() {
    minimize(true);
    store(key, "pause:" + current);
    expand(false);
  }
  function finish() {
    store(key, "done");
    change(null);
    record([]);
    expand(false);
    void markDiscoveryTourCompleted().catch(() => {});
  }
  if (!visible) return null;
  const completedSteps = steps.filter((s) => s.confirmed || visited.includes(s.key)).length;
  const doneHere = step && (step.confirmed || visited.includes(step.key));
  const end = current === "end";
  return (
    <section className={"fieldGuide" + (small ? " compactGuide" : "")} ref={focus} aria-label="Prise en main">
      {small ? (
        <button className="textAction" onClick={() => go(index)}>
          <Icon name="playCircle" />
          Reprendre la visite {index > 0 && !end ? `· ${index}/${steps.length}` : ""}
          <Icon name="right" />
        </button>
      ) : (
        <>
          <div className="guideRow">
            <button
              className="guideSteps"
              onClick={() => expand(!list)}
              aria-expanded={list}
              aria-label="Étapes de la visite"
            >
              <Icon name="route" /> {step ? `${index} / ${steps.length}` : "Prise en main"} <Icon name="down" />
            </button>
            <div className="guideLine">
              {steps.map((s, i) => (
                <button
                  key={s.key}
                  aria-current={index === i + 1 ? "step" : undefined}
                  aria-label={s.title}
                  title={s.title}
                  onClick={() => go(i + 1)}
                  className={s.confirmed || visited.includes(s.key) ? "checked" : ""}
                />
              ))}
            </div>
            <button className="guidePause" onClick={pause} title="Réduire la visite">
              Plus tard
            </button>
            <button className="tool" aria-label="Quitter la visite" onClick={finish} title="Quitter la visite">
              <Icon name="cross" />
            </button>
          </div>
          {list ? (
            <nav aria-label="Sommaire de la visite" className="guideMap">
              {steps.map((s, i) => (
                <button key={s.key} onClick={() => go(i + 1)} aria-current={i + 1 === index ? "step" : undefined}>
                  <Icon name={s.confirmed || visited.includes(s.key) ? "check" : s.icon} />
                  {s.title}
                </button>
              ))}
            </nav>
          ) : null}
          <div className="guideBody">
            <div aria-live="polite">
              <h2>
                {step?.title || (end ? "Votre visite est terminée" : "Bienvenue chez " + company)}
                {doneHere ? (
                  <span aria-label="Étape réalisée" role="img">
                    <Icon name="check" />
                  </span>
                ) : null}
              </h2>
              <p>
                {step?.body ||
                  (end
                    ? `${completedSteps} sur ${steps.length} étapes réalisées. Retrouvez cette visite dans Aide et contact.`
                    : admin
                      ? "Vérifiez votre entreprise, ajoutez un salarié puis suivez son premier parcours. Vous pouvez reprendre la visite à tout moment."
                      : "Repérez les échéances de la semaine et suivez les parcours de votre équipe. Vous pouvez reprendre la visite à tout moment.")}
              </p>
            </div>
            <div className="guideActions">
              {index > 0 ? (
                <button className="tool" aria-label="Étape précédente" onClick={() => go(index - 1)}>
                  <Icon name="left" />
                </button>
              ) : null}
              {step ? (
                <>
                  {step.key === "staff" && admin && !facts?.employeeId && pathname !== "/dashboard/employees/import" ? (
                    <Link className="textAction" href="/dashboard/employees/import">
                      Importer
                    </Link>
                  ) : null}
                  {!matches ? (
                    <Link className={doneHere ? "textAction" : "add"} href={step.link}>
                      {step.action}
                      <Icon name="arrow" />
                    </Link>
                  ) : step.hint && !doneHere ? (
                    <button
                      className="textAction"
                      onClick={() => {
                        const el =
                          document.querySelector<HTMLElement>("[data-guide-target]") ||
                          (step.hint && document.querySelector<HTMLElement>("#workspace-main " + step.hint));
                        if (el) {
                          if (el instanceof HTMLDetailsElement) el.open = true;
                          el.scrollIntoView({ block: "center" });
                          const control = el.matches("input, select, button, textarea, a")
                            ? el
                            : el.querySelector<HTMLElement>("button, input, select, textarea, summary, a");
                          control?.focus({ preventScroll: true });
                        } else if (step.link.includes("#")) router.push(step.link);
                        else expand(true);
                      }}
                    >
                      Me repérer
                    </button>
                  ) : null}
                  <button className={doneHere || matches ? "add" : "textAction"} onClick={() => go(index + 1)}>
                    {doneHere || matches ? "Suivant" : "Passer"}
                    <Icon name="right" />
                  </button>
                </>
              ) : end ? (
                <button
                  className="add"
                  onClick={() => {
                    finish();
                    router.push("/dashboard");
                  }}
                >
                  Terminer
                  <Icon name="check" />
                </button>
              ) : (
                <>
                  <button className="textAction" onClick={finish}>
                    Passer la visite
                  </button>
                  <button className="add" onClick={() => go(1)}>
                    Commencer
                    <Icon name="arrow" />
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
