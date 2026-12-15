"use client";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, LockKeyhole, Undo2, Redo2, X, Paperclip } from "lucide-react";
import {
  addDays,
  asDay,
  shortDate,
  closedStage,
  restriction,
  shiftPreview,
  validateShift,
  type Journey,
  type Stage,
  type DateEdit,
} from "@/lib/pilotPlanning";
import { Icon, Face, Meter, symbol, theme } from "@/components/atelier/Studio";
import { Panel } from "@/components/atelier/Panel";
import { scheduleStages } from "./schedule";

type Move = { event: string; changes: DateEdit[]; receipt: string };
type Focus = { event: string; id: string; to: string };
type Props = {
  initialFilter?: string;
  people: { id: string; firstName: string; lastName: string; position: string | null }[];
  query: string;
  organization: string;
  day?: string;
  rows: Journey[];
  canEdit: boolean;
  today: string;
};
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

export function JourneyBoard({ day, rows, canEdit, today, initialFilter, people, query, organization }: Props) {
  const router = useRouter();
  const [start, setStart] = useState(addDays(day || today, -2));
  const dates = Array.from({ length: 9 }, (_, i) => addDays(start, i));
  const [table, setTable] = useState(false);
  const [view, setView] = useState(initialFilter === "open" || initialFilter === "late" ? initialFilter : "all");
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
    const bounds = e.currentTarget.closest(".calls")!.getBoundingClientRect();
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
  const [filter, toggle] = useState(false);
  const who = (r: Journey) => (
    <Link className="who" href={`/dashboard/employees/${r.person}?parcours=${r.id}`}>
      <Face id={r.person} size={35} />
      <span>
        <b>{r.name}</b>
        <small>{r.title}</small>
      </span>
      {!table ? (
        <span className="laneStamp" aria-hidden="true">
          {shortDate(nextStage(r)?.date || r.start)}
        </span>
      ) : null}
    </Link>
  );
  const file = (r: Journey, s: Stage) => `/dashboard/employees/${r.person}?parcours=${r.id}&etape=${s.id}`;
  return (
    <>
      <div id="tools">
        <div className="titlebar row between">
          <div className="row heading">
            <h2>Parcours RH</h2>
            <span className="smallOrg">{organization}</span>
          </div>
          <div className="row actions">
            {canEdit ? (
              <>
                <button
                  className="tool"
                  title="Annuler le déplacement"
                  aria-label="Annuler le déplacement"
                  disabled={!back.length || pending}
                  onClick={() => replay(back.at(-1)!, "undo")}
                >
                  <Undo2 size={16} />
                </button>
                <button
                  className="tool"
                  title="Rétablir le déplacement"
                  aria-label="Rétablir le déplacement"
                  disabled={!forward.length || pending}
                  onClick={() => replay(forward.at(-1)!, "redo")}
                >
                  <Redo2 size={16} />
                </button>
                <NewJourney people={people} />
              </>
            ) : null}
          </div>
        </div>
        <div className="row between actionbar">
          <div className="tabs">
            {["Chronologie", "Tableau"].map((label, i) => (
              <button key={label} aria-pressed={table === !!i} onClick={() => setTable(!!i)}>
                <Icon name={i ? "table" : "timeline"} />
                {label}
              </button>
            ))}
          </div>
          <div className="row toolbar">
            {!table ? (
              <div className="period">
                <button className="tool" aria-label="Période précédente" onClick={() => setStart(addDays(start, -7))}>
                  <Icon name="left" />
                </button>
                <button onClick={() => setStart(addDays(today, -2))} title="Revenir à aujourd’hui">
                  {start.slice(0, 7) === dates[8].slice(0, 7) ? Number(start.slice(8)) : shortDate(start)} –{" "}
                  {shortDate(dates[8])} <span>{dates[8].slice(0, 4)}</span>
                </button>
                <button className="tool" aria-label="Période suivante" onClick={() => setStart(addDays(start, 7))}>
                  <Icon name="right" />
                </button>
              </div>
            ) : null}
            <button
              aria-label="Filtrer les parcours"
              className={view !== "all" || query ? "tool applied" : "tool"}
              onClick={() => toggle(true)}
            >
              <Icon name="sliders" />
            </button>
          </div>
        </div>
      </div>
      {filter ? (
        <Panel title="Filtrer les parcours" onClose={() => toggle(false)}>
          <form
            className="studioForm"
            method="get"
            onSubmit={(e) => {
              const values = new FormData(e.currentTarget);
              if (values.get("q") === query) {
                e.preventDefault();
                toggle(false);
              }
            }}
          >
            {day ? <input type="hidden" name="jour" value={day} /> : null}
            <label>
              Salarié ou parcours
              <input data-first name="q" type="search" defaultValue={query} />
            </label>
            <label>
              Avancement
              <select value={view} name="etat" onChange={(e) => setView(e.target.value)}>
                <option value="all">Tous les parcours</option>
                <option value="open">Étapes ouvertes</option>
                <option value="late">En retard</option>
              </select>
            </label>
            <button type="submit" className="add">
              Afficher
            </button>
            <Link
              href="/dashboard/events"
              onClick={() => {
                setView("all");
                toggle(false);
              }}
            >
              Réinitialiser
            </Link>
          </form>
        </Panel>
      ) : null}
      <div id="board">
        {!focus && message ? (
          <p role="status" className="jb-message">
            {message}
          </p>
        ) : null}
        {!visible.length ? (
          <div className="empty">
            {query || rows.length ? "Aucun parcours pour ce filtre." : "Aucun parcours actif."}{" "}
            <Link
              className="underline"
              onClick={() => setView("all")}
              href={query || rows.length ? "/dashboard/events" : "/dashboard/employees"}
            >
              {query || rows.length ? "Tout afficher" : "Voir les salariés"}
            </Link>
          </div>
        ) : table ? (
          <div className="spreadsheet">
            <div className="tableHead">
              <span>Salarié</span>
              <span>Prochaine étape</span>
              <span>Responsable</span>
              <span>Échéance</span>
              <span>Avancement</span>
            </div>
            {visible.map((r) => {
              const t = nextStage(r),
                next = t && !closedStage(t) ? t : null;
              return (
                <div key={r.id} className={"tableRow " + theme(r.title)}>
                  {who(r)}
                  <div className="nextStep">
                    {!next ? <Icon name="check" /> : null}
                    <Link href={next ? file(r, next) : "/dashboard/events/" + r.id}>
                      {next?.label || "Parcours terminé"}
                    </Link>
                  </div>
                  <span className="owner">
                    {next?.assigned ? <Face id={next.assigned} size={25} /> : null}
                    {next?.assigned?.split(" ")[0] || "—"}
                  </span>
                  <span className={next && next.date <= today ? "due hot" : "due"}>
                    {next ? shortDate(next.date) : "—"}
                  </span>
                  <Meter done={r.stages.filter(closedStage).length} total={r.stages.length} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="timeline" style={{ "--today": dates.indexOf(today) } as CSSProperties}>
            <div className="scaleHead">
              <span className="label">Salarié</span>
              <div className="scale">
                {dates.map((d) => (
                  <Link
                    className={`tick ${d === today ? "now" : ""} ${d === day ? "highlighted" : ""}`}
                    key={d}
                    title={"Voir le " + shortDate(d)}
                    href={`/dashboard/calendar?view=all&month=${d.slice(0, 7)}&day=${d}`}
                  >
                    <span>{weekday(d)}</span>
                    <b>{Number(d.slice(8))}</b>
                  </Link>
                ))}
              </div>
            </div>
            <div className="plot">
              <div className="gridLines" aria-hidden="true">
                {day && dates.includes(day) ? (
                  <div className="dayWash" style={{ "--column": dates.indexOf(day) } as CSSProperties} />
                ) : null}
                {dates.includes(today) ? <div className="todayLine" /> : null}
              </div>
              {visible.map((r, index) => {
                const next = nextStage(r),
                  here = r.stages.filter((t) => dates.includes(t.date));
                const points = r.stages.map((t) => (((+asDay(t.date) - +asDay(start)) / 86400000 + 0.5) * 100) / 9),
                  left = Math.max(0, Math.min(...points)),
                  right = Math.min(100, Math.max(...points));
                return (
                  <div
                    key={r.id}
                    data-row={r.id}
                    style={{ "--r": index } as CSSProperties}
                    className={"lane " + theme(r.title)}
                  >
                    {who(r)}
                    <div className="calls">
                      {left < right ? (
                        <div className="strand" style={{ left: left + "%", width: right - left + "%" }} />
                      ) : null}
                      {drag?.event === r.id ? (
                        <div className="studioDrop" style={{ left: (dates.indexOf(drag.to) * 100) / 9 + "%" }} />
                      ) : null}
                      {dates.map((day, pos) => {
                        const group = here.filter((t) => t.date === day);
                        const s =
                          group.find((item) => !restriction(item)) ||
                          group.find((item) => !closedStage(item)) ||
                          group[0];
                        if (!s) return null;
                        const movable = canEdit && !restriction(s) && !pending,
                          edge = pos === 0 || pos === 8,
                          near = here.some((o) => Math.abs(dates.indexOf(o.date) - pos) === 1);
                        const pin = next?.date === day;
                        return (
                          <button
                            key={day}
                            className={`event ${pin ? "keydate" : ""} ${closedStage(s) ? "complete" : ""} ${movable ? "movable" : ""} ${edge ? "edge" : ""} ${near ? "crowded" : ""} ${edge && near ? "compact" : ""}`}
                            data-point={pos}
                            style={{ "--pos": pos, "--width": 1, "--n": pos } as CSSProperties}
                            title={group.map((t) => t.label).join(" · ")}
                            aria-label={`${r.name}, ${shortDate(day)}, ${group.map((t) => t.label).join(", ")}`}
                            aria-keyshortcuts={movable ? "ArrowLeft ArrowRight" : undefined}
                            onClick={(e) => {
                              if (e.detail && suppressClick.current) return;
                              if (group.length > 1) select(r, s);
                              else router.push(file(r, s));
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
                            <Icon
                              className="evtIcon"
                              name={closedStage(s) ? "check" : movable && pin ? "drag" : symbol(s.label)}
                            />
                            {movable && pin && edge && near ? (
                              <Icon name={symbol(s.label)} className="shortIcon" />
                            ) : null}
                            <span>{s.label}</span>
                            {group.length > 1 ? <b>+{group.length - 1}</b> : null}
                          </button>
                        );
                      })}
                      {!here.length ? (
                        next ? (
                          <button
                            className={"outOfView" + (next.date > start ? " future" : "")}
                            onClick={() => setStart(addDays(next.date, -2))}
                          >
                            {shortDate(next.date)}
                          </button>
                        ) : (
                          <Link className="outOfView" href={"/dashboard/events/" + r.id}>
                            Ouvrir
                          </Link>
                        )
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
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
        <Link href={`/dashboard/employees/${row.person}?parcours=${row.id}&etape=${stage.id}`}>{row.name}</Link>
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
        <Link className="jb-more" href={`/dashboard/employees/${row.person}?parcours=${row.id}&etape=${stage.id}`}>
          Voir l’étape dans la fiche <ArrowRight size={15} />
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
        className="add"
        aria-label="Nouveau parcours"
        onClick={() => {
          setSearch("");
          dialog.current?.showModal();
        }}
      >
        <Icon name="plus" />
        <span>Nouveau parcours</span>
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
