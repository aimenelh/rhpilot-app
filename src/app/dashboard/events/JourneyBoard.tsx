"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Check, LockKeyhole, Undo2, Redo2, X, Paperclip } from "lucide-react";
import {
  addDays,
  asDay,
  shortDate,
  closedStage,
  restriction,
  shiftPreview,
  tint,
  validateShift,
  type Journey,
  type Stage,
  type DateEdit,
} from "@/lib/pilotPlanning";
import { scheduleStages } from "./schedule";

type Move = { event: string; changes: DateEdit[]; receipt: string };
type Focus = { event: string; id: string; to: string };
type Props = { day?: string; rows: Journey[]; canEdit: boolean; today: string };
const weekday = (day: string) =>
  asDay(day).toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" }).slice(0, 3);
function nextStage(row: Journey) {
  const ordered = [...row.stages].sort((a, b) => a.date.localeCompare(b.date));
  return ordered.find((s) => !closedStage(s)) ?? ordered.at(-1);
}

// Only update the previous revision of each affected task. Older moves
// remain chained to it. Never adopt a version written by another session.
function relink(history: Move[], edits: DateEdit[], saved: DateEdit[]) {
  const revisions = new Map(edits.map((e) => [e.id, e.updated]));
  return history.map((m) => ({
    ...m,
    changes: m.changes.map((c) =>
      revisions.get(c.id) === c.updated ? { ...c, updated: saved.find((s) => s.id === c.id)!.updated } : c,
    ),
  }));
}

export function JourneyBoard({ day, rows, canEdit, today }: Props) {
  const router = useRouter();
  const [start, setStart] = useState(addDays(day || today, -2));
  const dates = Array.from({ length: 9 }, (_, i) => addDays(start, i));
  const [table, setTable] = useState(false);
  const [view, setView] = useState("all");
  const [back, setBack] = useState<Move[]>([]);
  const [forward, setForward] = useState<Move[]>([]);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [drag, setDrag] = useState<Focus | null>(null);
  const press = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const current = rows.find((r) => r.id === focus?.event);
  const active = current?.stages.find((s) => s.id === focus?.id);
  const visible = rows.filter(
    (r) => view === "all" || r.stages.some((s) => !closedStage(s) && (view === "open" || s.date < today)),
  );
  const select = (r: Journey, s: Stage, to = s.date) => {
    setMessage("");
    setFocus({ event: r.id, id: s.id, to });
  };
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        press.current = null;
        setDrag(null);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const target = (e: PointerEvent<HTMLButtonElement>) => {
    const bounds = e.currentTarget.closest(".jb-track")!.getBoundingClientRect();
    const col = Math.floor(((e.clientX - bounds.left) * dates.length) / bounds.width);
    return e.clientY >= bounds.top && e.clientY <= bounds.bottom ? dates[col] : undefined;
  };
  async function commit(event: string, edits: DateEdit[], mode: "save" | "undo" | "redo" = "save", receipt?: string) {
    if (pending) return;
    setMessage("");
    setPending(true);
    try {
      const result = await scheduleStages(event, edits, receipt);
      if ("error" in result) {
        setMessage(result.error);
        return;
      }
      const move = { event, changes: result.changes, receipt: result.receipt };
      const undoing = mode === "undo";
      const oldBack = relink(undoing ? back.slice(0, -1) : back, edits, result.changes);
      const oldForward = relink(mode === "redo" ? forward.slice(0, -1) : forward, edits, result.changes);
      setBack(undoing ? oldBack : [...oldBack.slice(-19), move]);
      setForward(undoing ? [...oldForward, move] : mode === "redo" ? oldForward : []);
      setMessage(
        undoing
          ? "Déplacement annulé."
          : mode === "redo"
            ? "Déplacement rétabli."
            : edits.length === 1
              ? "Échéance modifiée."
              : `${edits.length} échéances modifiées.`,
      );
      setFocus(null);
      if (!dates.includes(edits[0].to)) setStart(addDays(edits[0].to, -2));
      router.refresh();
    } catch {
      setMessage("Connexion interrompue. Actualisez le parcours pour vérifier les dates.");
    } finally {
      setPending(false);
    }
  }
  function replay(move: Move, mode: "undo" | "redo") {
    void commit(
      move.event,
      move.changes.map((c) => ({ ...c, from: c.to, to: c.from })),
      mode,
      move.receipt,
    );
  }
  return (
    <>
      <div className="jb-tools">
        <div className="jb-tabs">
          {["Chronologie", "Tableau"].map((label, i) => (
            <button key={label} aria-pressed={table === !!i} onClick={() => setTable(!!i)}>
              {label}
            </button>
          ))}
        </div>
        <select aria-label="Filtrer les parcours" value={view} onChange={(e) => setView(e.target.value)}>
          <option value="all">Tous les parcours</option>
          <option value="open">Étapes ouvertes</option>
          <option value="late">En retard</option>
        </select>
        <div className="jb-nav">
          {canEdit && (
            <>
              <button
                title="Annuler le déplacement"
                aria-label="Annuler le déplacement"
                disabled={!back.length || pending}
                onClick={() => replay(back.at(-1)!, "undo")}
              >
                <Undo2 size={16} />
              </button>
              <button
                title="Rétablir le déplacement"
                aria-label="Rétablir le déplacement"
                disabled={!forward.length || pending}
                onClick={() => replay(forward.at(-1)!, "redo")}
              >
                <Redo2 size={16} />
              </button>
            </>
          )}
          {!table && (
            <>
              <button aria-label="Semaine précédente" onClick={() => setStart(addDays(start, -7))}>
                <ChevronLeft size={17} />
              </button>
              <button onClick={() => setStart(addDays(today, -2))}>Aujourd’hui</button>
              <button aria-label="Semaine suivante" onClick={() => setStart(addDays(start, 7))}>
                <ChevronRight size={17} />
              </button>
            </>
          )}
        </div>
      </div>
      {!focus && message && (
        <p role="status" className="jb-message">
          {message}
        </p>
      )}
      {!visible.length ? (
        <p className="py-8">Aucun parcours avec ce filtre.</p>
      ) : (
        <div className="jb-scroll">
          {table ? (
            <table className="jb-list">
              <thead>
                <tr>
                  {["Salarié", "Parcours", "Étapes faites", "Étape à suivre", "Responsable", "Échéance"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const step = nextStage(row);
                  const open = step && !closedStage(step);
                  return (
                    <tr key={row.id}>
                      <td>
                        <Link href={`/dashboard/employees/${row.person}`}>{row.name}</Link>
                      </td>
                      <td>
                        <Link href={`/dashboard/events/${row.id}`}>{row.title}</Link>
                      </td>
                      <td>
                        {row.stages.filter((s) => s.status === "DONE").length} /{" "}
                        {row.stages.filter((s) => s.status !== "CANCELLED").length}
                      </td>
                      <td>
                        {open ? (
                          <button onClick={() => select(row, step)}>{step.label}</button>
                        ) : step ? (
                          "Terminé"
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{open ? step.assigned || "À assigner" : "—"}</td>
                      <td>
                        {open ? (
                          <button className={step.date < today ? "text-red-700" : ""} onClick={() => select(row, step)}>
                            {shortDate(step.date)} {step.date.slice(0, 4)}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="jb-paper">
              <div className="jb-lane jb-date">
                <div className="jb-person">
                  <b>
                    {shortDate(start)} – {shortDate(dates[8])} {dates[8].slice(0, 4)}
                  </b>
                  <small>{visible.length} parcours</small>
                </div>
                <div className="jb-track">
                  {dates.map((day) => (
                    <div key={day} data-now={day === today} className="jb-cell">
                      {weekday(day)}
                      <strong>{Number(day.slice(-2))}</strong>
                    </div>
                  ))}
                </div>
              </div>
              {visible.map((r) => {
                const next = nextStage(r);
                const here = r.stages.filter((s) => dates.includes(s.date));
                return (
                  <div key={r.id} className="jb-lane" data-tint={tint(r.key)}>
                    <div className="jb-person jb-id">
                      <span className="jb-monogram" aria-hidden="true">
                        {r.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((n) => n.charAt(0))
                          .join("")
                          .toUpperCase()}
                      </span>
                      <Link href={`/dashboard/employees/${r.person}`}>{r.name}</Link>
                      <Link className="jb-title" href={`/dashboard/events/${r.id}`}>
                        {r.title} <ArrowRight size={12} />
                      </Link>
                    </div>
                    <div className="jb-track">
                      {dates.map((day) => {
                        const group = here.filter((s) => s.date === day);
                        const s =
                          group.find((item) => !restriction(item)) ||
                          group.find((item) => !closedStage(item)) ||
                          group[0];
                        const movable = s && canEdit && !restriction(s) && !pending;
                        return (
                          <div
                            key={day}
                            className="jb-cell"
                            data-now={day === today}
                            data-drop={drag?.event === r.id && drag.to === day}
                          >
                            {s && (
                              <button
                                className="jb-stage"
                                data-move={!!movable}
                                data-closed={closedStage(s)}
                                title={group.map((t) => t.label).join(" · ")}
                                aria-label={`${r.name}, ${shortDate(day)}, ${group.map((t) => t.label).join(", ")}`}
                                onClick={(e) => {
                                  if (e.detail && suppressClick.current) return;
                                  select(r, s);
                                }}
                                onPointerDown={(e) => {
                                  suppressClick.current = false;
                                  if (!movable || !e.isPrimary || e.button !== 0) return;
                                  press.current = { id: s.id, x: e.clientX, y: e.clientY, moved: false };
                                  e.currentTarget.setPointerCapture(e.pointerId);
                                }}
                                onPointerMove={(e) => {
                                  const p = press.current;
                                  if (p?.id !== s.id || !e.isPrimary) return;
                                  if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
                                  p.moved = true;
                                  suppressClick.current = true;
                                  const to = target(e);
                                  setDrag(to ? { event: r.id, id: s.id, to } : null);
                                }}
                                onPointerCancel={() => {
                                  press.current = null;
                                  setDrag(null);
                                }}
                                onPointerUp={(e) => {
                                  if (press.current?.id !== s.id) return;
                                  const to = target(e);
                                  if (press.current.moved && to && to !== s.date) select(r, s, to);
                                  press.current = null;
                                  setDrag(null);
                                }}
                                onKeyDown={(e) => {
                                  if (movable && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
                                    e.preventDefault();
                                    select(r, s, addDays(day, e.key === "ArrowRight" ? 1 : -1));
                                  }
                                }}
                              >
                                {closedStage(s) ? (
                                  <Check size={12} />
                                ) : restriction(s) ? (
                                  <LockKeyhole size={12} />
                                ) : null}
                                <span>{s.label}</span>
                                {group.length > 1 && <b>+{group.length - 1}</b>}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {!here.length &&
                        (next ? (
                          <button className="jb-jump" onClick={() => setStart(addDays(next.date, -2))}>
                            {next.date < start ? "← " : ""}
                            {next.label} · {shortDate(next.date)} {next.date.slice(0, 4)}
                            {next.date > dates[8] ? " →" : ""}
                          </button>
                        ) : (
                          <Link className="jb-jump" href={`/dashboard/events/${r.id}`}>
                            Ouvrir le parcours
                          </Link>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {current && active && focus && (
        <StageReview
          key={active.id}
          row={current}
          stage={active}
          today={today}
          initial={focus.to}
          message={message}
          pending={pending}
          canEdit={canEdit}
          select={(s) => select(current, s)}
          close={() => {
            if (!pending) {
              setFocus(null);
              setMessage("");
            }
          }}
          save={(changes) => void commit(current.id, changes)}
        />
      )}
    </>
  );
}

export function StageReview({
  row,
  stage,
  initial,
  today,
  message,
  pending,
  canEdit,
  select,
  close,
  save,
}: {
  row: Journey;
  stage: Stage;
  initial: string;
  today: string;
  message: string;
  pending: boolean;
  canEdit: boolean;
  select: (s: Stage) => void;
  close: () => void;
  save: (changes: DateEdit[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [to, setTo] = useState(initial);
  const [linked, setLinked] = useState(false);
  // Keep the original revision while reviewing the proposed change.
  const [snapshot] = useState(row);
  const from = snapshot.stages.find((s) => s.id === stage.id)!;
  const changes = shiftPreview(snapshot.stages, from, to, linked);
  const warning = changes.length ? validateShift(changes, today) : "";
  const blocked = restriction(stage);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="jb-drawer"
      aria-labelledby="jb-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <article>
        <button aria-label="Fermer" disabled={pending} className="jb-exit" onClick={close}>
          <X size={20} />
        </button>
        <Link href={`/dashboard/employees/${row.person}`}>{row.name}</Link>
        <h2 id="jb-title">{row.title}</h2>
        <p>
          Début du parcours le {shortDate(row.start)} {row.start.slice(0, 4)}
        </p>
        <ul>
          {row.stages.map((s) => (
            <li key={s.id}>
              <button aria-pressed={s.id === stage.id} onClick={() => select(s)} disabled={pending}>
                <span>
                  {s.label}
                  <small>
                    {s.assigned || "À assigner"}
                    {s.proof && (
                      <>
                        <Paperclip size={12} />
                        {s.attached ? "Pièce déposée" : "Pièce attendue"}
                      </>
                    )}
                  </small>
                </span>
                {restriction(s) && (closedStage(s) ? <Check size={14} /> : <LockKeyhole size={13} />)}
                <time>
                  {shortDate(s.date)} {s.date.slice(0, 4)}
                </time>
              </button>
            </li>
          ))}
        </ul>
        {canEdit && !blocked ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!warning && changes.length && !pending) save(changes);
            }}
          >
            <label>
              Échéance de l’étape
              <input
                type="date"
                min={today}
                max="9999-12-31"
                required
                value={to}
                disabled={pending}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            {snapshot.stages.some(
              (s) => s.id !== stage.id && !restriction(s) && s.deadlineType === "ORGANIZATIONAL_DEFAULT",
            ) && (
              <label>
                <input
                  type="checkbox"
                  checked={linked}
                  disabled={pending}
                  onChange={(e) => setLinked(e.target.checked)}
                />{" "}
                Décaler aussi les autres étapes internes ouvertes
              </label>
            )}
            {changes.map((c) => (
              <p className="jb-change" key={c.id}>
                {snapshot.stages.find((s) => s.id === c.id)?.label}
                <span>
                  {shortDate(c.from)} {c.from.slice(0, 4)} → {shortDate(c.to)} {c.to.slice(0, 4)}
                </span>
              </p>
            ))}
            {changes.length > 0 && <small>La date du contrat et les échéances légales restent inchangées.</small>}
            {warning && <p role="alert">{warning}</p>}
            <button type="submit" className="jb-save" disabled={pending || !!warning || !changes.length}>
              {pending ? "Enregistrement…" : "Confirmer le déplacement"}
            </button>
          </form>
        ) : (
          <p>{blocked || "Consultation du parcours"}</p>
        )}
        {message && <p role="alert">{message}</p>}
        <Link className="jb-more" href={`/dashboard/events/${row.id}`}>
          Ouvrir le parcours complet <ArrowRight size={15} />
        </Link>
      </article>
    </dialog>
  );
}

export function NewJourney({
  people,
}: {
  people: { id: string; firstName: string; lastName: string; position: string | null }[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  const fold = (s: string) =>
    s
      .toLocaleLowerCase("fr")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const terms = fold(search.trim()).split(/\s+/);
  const matches = people.filter((p) =>
    terms.every((t) => fold([p.firstName, p.lastName, p.position].join(" ")).includes(t)),
  );
  return (
    <>
      <button
        className="jb-create"
        onClick={() => {
          setSearch("");
          dialog.current?.showModal();
        }}
      >
        + Nouveau parcours
      </button>
      <dialog
        ref={dialog}
        className="jb-drawer jb-new"
        aria-labelledby="create-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <article>
          <button aria-label="Fermer" className="jb-exit" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
          <h2 id="create-title">Nouveau parcours</h2>
          <input
            type="search"
            autoFocus
            aria-label="Choisir un salarié"
            placeholder="Nom, prénom ou poste"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div>
            {matches.map((p) => (
              <Link
                key={p.id}
                href={`/dashboard/employees/${p.id}#lancer-parcours`}
                prefetch={false}
                onClick={() => dialog.current?.close()}
              >
                <span>
                  {p.firstName} {p.lastName}
                  <small>{p.position}</small>
                </span>
                <ArrowRight size={15} />
              </Link>
            ))}
            {!matches.length && <p className="py-5">Aucun salarié trouvé.</p>}
          </div>
          <Link className="jb-more" href="/dashboard/employees/new">
            Ajouter un salarié
          </Link>
          <Link className="jb-more" href="/dashboard/events/bulk-trigger">
            Déclencher en masse
          </Link>
        </article>
      </dialog>
    </>
  );
}
