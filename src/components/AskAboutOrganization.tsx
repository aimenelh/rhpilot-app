"use client";
import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { Art, Icon } from "./atelier/Studio";
import type { SearchResults } from "./GlobalSearch";
import { askAboutOrganizationAction, type AskAboutOrganizationState } from "@/app/dashboard/aiActions";
type Message = { role: "user" | "assistant"; text: string; time: string };
function nowLabel() {
  return new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
// Filet de sécurité : le system prompt interdit le Markdown à l'IA,
// mais un modèle peut occasionnellement en glisser malgré tout. Plutôt
// que d'afficher des astérisques bruts à l'écran, on les convertit en
// vrai gras — sans dangerouslySetInnerHTML, juste un découpage de texte.
function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

type Hit = { title: string; subtitle: string; href: string };
function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="add" disabled={pending} aria-label="Envoyer">
      {pending ? "…" : <Icon name="arrow" />}
    </button>
  );
}
export function AskAboutOrganization({
  aiEnabled,
  admin,
  payroll,
  today,
  firstName,
  signals = [],
}: {
  aiEnabled: boolean;
  admin: boolean;
  payroll: boolean;
  today: Hit[];
  firstName: string;
  signals?: Hit[];
}) {
  const [state, formAction] = useFormState<AskAboutOrganizationState, FormData>(askAboutOrganizationAction, undefined);
  const [messages, setMessages] = useState<Message[]>([]);
  const [ask, setAsk] = useState(false),
    [query, setQuery] = useState("");
  const [rows, setRows] = useState<Hit[]>(today),
    [title, setTitle] = useState("Tâches du jour");
  const request = useRef<AbortController>();
  const last = useRef<AskAboutOrganizationState>(undefined);
  useEffect(() => {
    if (!state?.answer || state === last.current) return;
    last.current = state;
    setMessages((m) => [
      { role: "user", text: state.question, time: nowLabel() },
      { role: "assistant", text: state.answer, time: nowLabel() },
      ...m,
    ]);
    setQuery("");
  }, [state]);
  useEffect(() => () => request.current?.abort(), []);
  const search = async () => {
    request.current?.abort();
    const controller = (request.current = new AbortController());
    const q = query.trim();
    if (!q) {
      setRows(today);
      setTitle("Tâches du jour");
      return;
    }
    setTitle("Recherche…");
    setRows([]);
    try {
      const res = await fetch("/api/search?q=" + encodeURIComponent(q), { signal: controller.signal });
      if (!res.ok) throw Error();
      const data: SearchResults = await res.json();
      if (controller.signal.aborted) return;
      setTitle("Résultats");
      setRows([
        ...data.employees.map((e) => ({ title: e.label, subtitle: e.meta, href: "/dashboard/employees/" + e.id })),
        ...data.tasks.map((t) => ({
          title: t.label,
          subtitle: t.meta,
          href: "/dashboard/events/" + t.employeeEventId + "#task-" + t.id,
        })),
      ]);
    } catch {
      if (!controller.signal.aborted) setTitle("Recherche indisponible. Réessayez dans un instant.");
    }
  };
  return (
    <div className="office helpDesk">
      <div className="officeTitle">
        <h2>Le point{firstName ? " avec " + firstName : " du jour"}</h2>
      </div>
      <div className="helpLayout">
        <section>
          <form
            id="quickSearch"
            action={ask ? formAction : undefined}
            onSubmit={
              ask
                ? undefined
                : (e) => {
                    e.preventDefault();
                    void search();
                  }
            }
          >
            <label htmlFor="quickInput">
              {ask
                ? "Poser une question sur vos salariés et vos échéances"
                : "Chercher dans les dossiers et les tâches"}
            </label>
            <div className="row">
              <Icon name={ask ? "chat" : "search"} />
              <input
                id="quickInput"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                type="search"
                name="question"
                minLength={ask ? 1 : 2}
                maxLength={ask ? 500 : 100}
                required={ask}
                placeholder={ask ? "Quelles échéances arrivent cette semaine ?" : "Nom, tâche, parcours…"}
                autoComplete="off"
              />
              <Submit />
            </div>
          </form>
          <div className="quickIdeas">
            {signals.length ? (
              <button
                onClick={() => {
                  request.current?.abort();
                  setAsk(false);
                  setRows(signals);
                  setTitle("Points à vérifier");
                  setQuery("");
                }}
              >
                À vérifier · {signals.length} <Icon name="arrow" />
              </button>
            ) : null}
            {aiEnabled ? (
              <button onClick={() => setAsk(!ask)}>
                {ask ? "Rechercher" : "Poser une question"} <Icon name="arrow" />
              </button>
            ) : null}
            {admin ? (
              <Link href="/dashboard/absences">
                Congés en attente <Icon name="arrow" />
              </Link>
            ) : null}
            {payroll ? (
              <Link href="/dashboard/payroll">
                Variables à vérifier <Icon name="arrow" />
              </Link>
            ) : null}
            <button
              onClick={() => {
                request.current?.abort();
                setAsk(false);
                setRows(today);
                setTitle("Tâches du jour");
                setQuery("");
              }}
            >
              Tâches du jour <Icon name="arrow" />
            </button>
          </div>
          <div id="quickResult" aria-live="polite">
            {ask ? (
              <>
                {state?.error ? <p role="alert">{state.error}</p> : null}
                {messages.map((m, i) => (
                  <p key={i} className="studioAnswer">
                    <b>
                      {m.role === "user" ? "Vous" : "Copilote RH"} · {m.time}
                    </b>
                    {renderFormattedText(m.text)}
                  </p>
                ))}
                <p className="quiet">Vérifiez les éléments sensibles dans le dossier du salarié.</p>
              </>
            ) : (
              <>
                <h3>{title}</h3>
                {rows.map((item) => (
                  <Link className="quickRow" key={item.href + item.title} href={item.href}>
                    <span>
                      <b>{item.title}</b>
                      <small>{item.subtitle}</small>
                    </span>
                    <Icon name="arrow" />
                  </Link>
                ))}
                {!rows.length && title === "Résultats" ? (
                  <p>Aucun dossier ni tâche ne correspond à cette recherche.</p>
                ) : !rows.length && title === "Tâches du jour" ? (
                  <p>Aucune tâche prévue aujourd’hui.</p>
                ) : null}
              </>
            )}
          </div>
        </section>
        <aside>
          <Art asset="blazer-debout" />
        </aside>
      </div>
    </div>
  );
}
