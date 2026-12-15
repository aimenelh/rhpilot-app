"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { askAboutOrganizationAction } from "@/app/dashboard/aiActions";
import type { SearchResults } from "./GlobalSearch";
import { Icon } from "./atelier/Studio";
import "./copilote/conversation.css";

export type Hit = { title: string; subtitle: string; href: string };
type Entry = { user?: boolean; text: string; links?: Hit[]; error?: boolean };
type Mode = "ask" | "find";

function useConversation(aiEnabled: boolean) {
  const [entries, log] = useState<Entry[]>([]);
  const [draft, write] = useState("");
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<Mode>(aiEnabled ? "ask" : "find");
  const lock = useRef(false);
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  async function send() {
    const q = draft.trim();
    if (lock.current || !q || (mode === "find" && q.length < 2) || q.length > (mode === "ask" ? 500 : 100)) return;
    lock.current = true;
    setPending(true);
    write("");
    log((old) => [...old.slice(-38), { text: q, user: true }]);
    try {
      if (mode === "ask" && aiEnabled) {
        const data = new FormData();
        data.set("question", q);
        const answer = await askAboutOrganizationAction(undefined, data);
        if (!answer) throw new Error();
        log((old) => [...old, { text: answer.error || answer.answer, error: !!answer.error }]);
        if (answer.error) write(q);
      } else {
        const abort = (controller.current = new AbortController());
        const res = await fetch("/api/search?q=" + encodeURIComponent(q), { signal: abort.signal, cache: "no-store" });
        if (!res.ok) throw new Error();
        const result: SearchResults = await res.json();
        const links = [
          ...result.employees.map((e) => ({ title: e.label, subtitle: e.meta, href: "/dashboard/employees/" + e.id })),
          ...result.tasks.map((t) => ({
            title: t.label,
            subtitle: t.meta,
            href: "/dashboard/events/" + t.employeeEventId + "#task-" + t.id,
          })),
        ];
        log((old) => [
          ...old,
          {
            text: links.length
              ? links.length + " résultat" + (links.length > 1 ? "s" : "")
              : "Aucun dossier ni tâche ne correspond à cette recherche.",
            links,
          },
        ]);
      }
    } catch {
      log((old) => [...old, { text: "La demande n’a pas abouti. Réessayez dans un instant.", error: true }]);
      write(q);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return {
    aiEnabled,
    entries,
    draft,
    write,
    mode,
    setMode,
    pending,
    send,
    clear: () => {
      if (!lock.current) {
        log([]);
        write("");
      }
    },
  };
}
const Conversation = createContext<ReturnType<typeof useConversation> | null>(null);
// L'historique reste en mémoire pendant la navigation de ce membre uniquement.
export function AppCopilote({ aiEnabled, children }: { aiEnabled: boolean; children: ReactNode }) {
  const value = useConversation(aiEnabled);
  return <Conversation.Provider value={value}>{children}</Conversation.Provider>;
}

export function Chat({ compact = false, onClose }: { compact?: boolean; onClose?: () => void }) {
  const state = useContext(Conversation);
  const messages = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = messages.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state?.entries, state?.pending]);
  if (!state) return null;
  const { mode, setMode, entries, draft, write, pending, send, clear, aiEnabled } = state;
  const ask = aiEnabled && mode === "ask";
  const limit = ask ? 500 : 100;
  return (
    <section className={"pilotChat" + (compact ? " smallChat" : "")} aria-label="Conversation avec le Copilote RH">
      <header className={!compact && !entries.length ? "chatEmptyTitle" : undefined}>
        {compact ? <Icon name="chat" /> : null}
        <strong>{compact ? "Copilote RH" : "Vos échanges"}</strong>
        <div>
          {entries.length ? (
            <button
              type="button"
              className="chatTool"
              aria-label="Effacer la discussion"
              title="Effacer la discussion"
              disabled={pending}
              onClick={clear}
            >
              <Icon name="bin" />
            </button>
          ) : null}
          {compact ? (
            <>
              <Link
                href="/dashboard/copilote"
                title="Agrandir"
                aria-label="Ouvrir en pleine page"
                onClick={onClose}
                className="chatTool"
              >
                <Icon name="expand" />
              </Link>
              <button className="chatTool" onClick={onClose} aria-label="Réduire la discussion" title="Réduire">
                <Icon name="cross" />
              </button>
            </>
          ) : null}
        </div>
      </header>
      <div className="chatStream" ref={messages} role="log" aria-label="Messages" tabIndex={0}>
        <p className="chatMessage">
          {aiEnabled
            ? "Que souhaitez-vous vérifier dans vos dossiers RH ?"
            : "Quel salarié ou quelle tâche recherchez-vous ?"}
        </p>
        {!entries.length && aiEnabled ? (
          <div className="chatIdeas">
            {["Quelles échéances arrivent cette semaine ?", "Quelles tâches sont en retard ?"].map((q) => (
              <button
                key={q}
                onClick={() => {
                  setMode("ask");
                  write(q);
                  input.current?.focus();
                }}
              >
                {q}
                <Icon name="arrow" />
              </button>
            ))}
          </div>
        ) : null}
        {entries.map((m, i) => (
          <div key={i} className={"chatMessage" + (m.user ? " fromUser" : "") + (m.error ? " failed" : "")}>
            <span className="sr-only">{m.user ? "Vous. " : "Copilote RH. "}</span>
            {m.text
              .split(/(\*\*[^*]+\*\*)/g)
              .map((part, k) =>
                part.startsWith("**") && part.endsWith("**") ? <b key={k}>{part.slice(2, -2)}</b> : part,
              )}
            {m.links?.map((row, j) => (
              <Link key={j} className="chatResult" href={row.href} onClick={onClose}>
                <span>
                  {row.title}
                  <small>{row.subtitle}</small>
                </span>
                <Icon name="right" />
              </Link>
            ))}
          </div>
        ))}
        {pending ? (
          <p className="chatMessage typing" role="status">
            {ask ? "Réponse en cours…" : "Recherche en cours…"}
          </p>
        ) : null}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
          input.current?.focus();
        }}
      >
        {aiEnabled ? (
          <div className="chatModes" role="group" aria-label="Mode du copilote">
            {(["ask", "find"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                disabled={pending}
                onClick={() => {
                  setMode(m);
                  input.current?.focus();
                }}
              >
                <Icon name={m === "ask" ? "chat" : "search"} />
                {m === "ask" ? "Discussion" : "Recherche"}
              </button>
            ))}
          </div>
        ) : null}
        <div className="chatWrite">
          <input
            type="text"
            ref={input}
            placeholder={ask ? "Écrire au Copilote…" : "Nom du salarié, tâche…"}
            aria-label={ask ? "Votre question" : "Rechercher un salarié ou une tâche"}
            value={draft}
            maxLength={limit}
            minLength={ask ? 1 : 2}
            readOnly={pending}
            autoComplete="off"
            onChange={(e) => write(e.target.value)}
          />
          <button
            aria-label={ask ? "Envoyer" : "Rechercher dans les dossiers"}
            type="submit"
            disabled={pending || draft.trim().length < (ask ? 1 : 2) || draft.length > limit}
          >
            <Icon name={ask ? "arrow" : "search"} />
          </button>
        </div>
        {draft.length > limit ? <p role="alert">Limitez la recherche à {limit} caractères.</p> : null}
        {ask ? <small>Vérifiez les réponses dans les dossiers concernés.</small> : null}
      </form>
    </section>
  );
}

export function ChatButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    if (!window.matchMedia("(pointer:coarse)").matches) el.querySelector("input")?.focus({ preventScroll: true });
    return () => el.close();
  }, [open]);
  const close = () => setOpen(false);
  if (pathname === "/dashboard/copilote") return null;
  return (
    <>
      <button
        type="button"
        className="chatLauncher"
        aria-label="Discuter avec le Copilote RH"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        title="Copilote RH"
      >
        <Icon name="chat" />
        <span>Copilote</span>
      </button>
      {open ? (
        <dialog
          ref={dialog}
          className="chatFloat"
          aria-label="Copilote RH"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          onClick={(e) => {
            if (e.target === dialog.current) close();
          }}
        >
          <Chat compact onClose={close} />
        </dialog>
      ) : null}
    </>
  );
}
