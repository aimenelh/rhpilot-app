"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveEventButton } from "../../events/[id]/ArchiveEventButton";
import { Face, Icon, Meter, dateText, symbol, theme } from "@/components/atelier/Studio";
import { Panel } from "@/components/atelier/Panel";
import {
  shortDate,
  restriction,
  shiftPreview,
  validateShift,
  closedStage,
  type Stage,
  type Journey,
} from "@/lib/pilotPlanning";
import { TaskEditor } from "../../TaskEditor";
import { completeDashboardTask, reopenWorkspaceTask } from "../../events/actions";
import { scheduleStages } from "../../events/schedule";
type Track = Omit<Journey, "stages"> & { stages: Array<Stage & { owner: string | null }> };
export function FileRun({
  rows,
  tools,
  initial,
  taskId,
  today,
  members,
  admin,
}: {
  rows: Track[];
  tools?: Record<string, React.ReactNode>;
  initial?: string;
  taskId?: string;
  today: string;
  members: { id: string; name: string }[];
  admin: boolean;
}) {
  const router = useRouter();
  const [route, go] = useState(initial),
    [item, pick] = useState(taskId),
    [date, setDate] = useState(""),
    [linked, link] = useState(false);
  const [mode, show] = useState<"new" | "owner" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const row = rows.find((r) => r.id === route) || rows.find((r) => r.stages.some((t) => !closedStage(t))) || rows[0];
  const stages = row.stages.filter((s) => s.status !== "CANCELLED");
  const t = stages.find((s) => s.id === item) || stages.find((s) => !closedStage(s)) || stages[0];
  const [opened, open] = useState<string | null>(null);
  const target = row.stages.find((s) => s.id === opened);
  const cancelled = row.stages.filter((s) => s.status === "CANCELLED");
  useEffect(() => {
    const id = window.location.hash.match(/^#task-(.+)$/)?.[1];
    if (id && row.stages.some((s) => s.id === id)) {
      pick(id);
      open(id);
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  }, [row]);
  const changes = date && t ? shiftPreview(stages, t, date, linked) : [];
  const warning = changes.length ? validateShift(changes, today) : "";
  const reset = () => {
    setDate("");
    link(false);
    setError("");
  };
  async function save() {
    if (warning || !changes.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await scheduleStages(row.id, changes);
      if ("error" in response) {
        setError(response.error);
        return;
      }
      reset();
      router.refresh();
    } catch {
      setError("La connexion a été interrompue. Vérifiez le parcours avant de réessayer.");
    } finally {
      setBusy(false);
    }
  }
  async function check(stage: Stage) {
    if (busy || changes.length) return;
    if (stage.proof) {
      pick(stage.id);
      open(stage.id);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (closedStage(stage)) {
        const result = await reopenWorkspaceTask(stage.id);
        if (result.error) setError(result.error);
        else router.refresh();
      } else {
        const result = await completeDashboardTask(stage.id, undefined, new FormData());
        if (result?.error) setError(result.error);
        else router.refresh();
      }
    } catch {
      setError("Impossible de modifier l’étape. Actualisez le dossier.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={"fileSplit " + theme(row.title)}>
      <section className="runList">
        <div className="runTitle row between">
          {rows.length > 1 ? (
            <select
              id="switchTrack"
              value={row.id}
              aria-label="Parcours du salarié"
              disabled={busy}
              onChange={(e) => {
                go(e.target.value);
                pick(undefined);
                reset();
              }}
            >
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} · {shortDate(r.start)}
                </option>
              ))}
            </select>
          ) : (
            <h3>{row.title}</h3>
          )}
          <Meter done={stages.filter(closedStage).length} total={stages.length} />
        </div>
        <div className="threadList">
          {stages.map((s) => {
            const done = closedStage(s),
              edit = changes.find((e) => e.id === s.id);
            return (
              <div className={`threadItem ${s.id === t?.id ? "mark" : ""} ${done ? "done" : ""}`} key={s.id}>
                <button
                  className={"check" + (done ? " checked" : "")}
                  disabled={busy || !!changes.length}
                  role="checkbox"
                  aria-checked={done}
                  aria-label={(s.proof ? "Ouvrir la pièce · " : done ? "Rouvrir · " : "Terminer · ") + s.label}
                  onClick={() => check(s)}
                >
                  <Icon name="tick" />
                </button>
                <button
                  data-thread={s.id}
                  aria-pressed={s.id === t?.id}
                  disabled={busy}
                  onClick={() => {
                    pick(s.id);
                    reset();
                  }}
                >
                  <span className="taskBody">
                    <b>{s.label}</b>
                    <small>
                      {s.owner ? <Face id={s.owner} size={21} /> : null}
                      {s.assigned || "À assigner"}
                    </small>
                  </span>
                  <time dateTime={s.date}>
                    {edit ? (
                      <>
                        <del>{shortDate(s.date)}</del>
                        <b>{shortDate(edit.to)}</b>
                      </>
                    ) : (
                      shortDate(s.date)
                    )}
                  </time>
                  <Icon name="right" />
                </button>
              </div>
            );
          })}
        </div>
        {admin ? (
          <button className="addStep" onClick={() => show("new")}>
            <Icon name="plus" />
            Ajouter une étape
          </button>
        ) : null}
        {cancelled.length ? (
          <details className="stepCancelled">
            <summary>Étapes annulées · {cancelled.length}</summary>
            {cancelled.map((s) => (
              <button type="button" className="textAction" key={s.id} onClick={() => open(s.id)}>
                {s.label}
                <Icon name="right" />
              </button>
            ))}
          </details>
        ) : null}
        {admin ? (
          <details className="stepMore">
            <summary>Options du parcours</summary>
            <ArchiveEventButton eventId={row.id} />
          </details>
        ) : null}
      </section>
      {t ? (
        <section className="detailsSide" aria-label="Étape sélectionnée">
          <div className="stepTag">
            <Icon name={symbol(t.label)} />
            <span>
              {closedStage(t)
                ? "Terminée"
                : t.deadlineType === "LEGAL_DEADLINE"
                  ? "Échéance légale"
                  : t.date < today
                    ? "En retard"
                    : "À faire"}
            </span>
          </div>
          <h3>{t.label}</h3>
          <div className="decide">
            {admin && !restriction(t) ? (
              <label className="moveDate">
                <span>Échéance</span>
                <input
                  type="date"
                  min={today}
                  aria-label="Échéance"
                  disabled={busy}
                  value={date || t.date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setError("");
                  }}
                />
              </label>
            ) : (
              <div>
                <span>Échéance</span>
                <b>{dateText(t.date, { day: "numeric", month: "long", year: "numeric" })}</b>
              </div>
            )}
            <div>
              <span>Responsable</span>
              <button
                className="ownerPick"
                onClick={() => show("owner")}
                disabled={!admin || busy || closedStage(t) || !!changes.length}
              >
                {t.owner ? <Face id={t.owner} size={25} /> : null}
                {t.assigned || "À assigner"}
                {admin && !closedStage(t) ? <Icon name="down" /> : null}
              </button>
            </div>
            {changes.length > 0 &&
            stages.some((s) => s.id !== t.id && s.deadlineType === "ORGANIZATIONAL_DEFAULT" && !restriction(s)) ? (
              <label className="moveDate">
                <span>Décaler</span>
                <select value={linked ? "yes" : "no"} onChange={(e) => link(e.target.value === "yes")} disabled={busy}>
                  <option value="no">Cette étape</option>
                  <option value="yes">Étapes liées</option>
                </select>
              </label>
            ) : null}
          </div>
          {warning || error ? (
            <p role="alert" className="studioAlert">
              {error || warning}
            </p>
          ) : null}
          {changes.length ? (
            <>
              <div className="previewShift">
                <h4>Dates à confirmer</h4>
                {changes.map((change) => (
                  <div key={change.id}>
                    <span>{stages.find((s) => s.id === change.id)?.label}</span>
                    <del>{shortDate(change.from)}</del>
                    <b>{shortDate(change.to)}</b>
                  </div>
                ))}
              </div>
              <div className="endBtns">
                <button className="confirm" disabled={!!warning || busy} onClick={save}>
                  Appliquer les dates
                </button>
                <button disabled={busy} onClick={reset}>
                  Annuler
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="stepAdvice">
                {t.proof
                  ? t.attached
                    ? "Justificatif déposé."
                    : "Justificatif requis."
                  : t.attached
                    ? "Pièce jointe au parcours."
                    : ""}
              </p>
              <div className="endBtns">
                <button className="confirm" onClick={() => check(t)} disabled={busy}>
                  {t.proof ? "Vérifier la pièce" : closedStage(t) ? "Rouvrir l’étape" : "Marquer comme terminée"}
                </button>
                <button onClick={() => open(t.id)} className="editInFile">
                  <Icon name={admin ? "pen" : "file"} />
                  {admin ? "Options de l’étape" : "Détails"}
                </button>
              </div>
            </>
          )}
        </section>
      ) : (
        <p className="quiet">Aucune étape active.</p>
      )}
      {target && tools?.[target.id] ? (
        <Panel title={target.label} onClose={() => open(null)}>
          {tools[target.id]}
        </Panel>
      ) : null}
      {mode ? (
        <Panel title={mode === "new" ? "Ajouter une étape" : "Responsable"} onClose={() => show(null)}>
          <TaskEditor
            task={mode === "new" ? undefined : { id: t.id, label: t.label }}
            owner={t?.owner}
            journeys={[{ id: row.id, name: row.title }]}
            day={today}
            members={members}
            onSaved={() => {
              show(null);
              router.refresh();
            }}
          />
        </Panel>
      ) : null}
    </div>
  );
}
export function Launch({ children, expanded }: { children: React.ReactNode; expanded: boolean }) {
  const [open, show] = useState(expanded);
  useEffect(() => {
    const listen = () => {
      if (location.hash === "#lancer-parcours") show(true);
    };
    listen();
    window.addEventListener("hashchange", listen);
    return () => window.removeEventListener("hashchange", listen);
  }, []);
  return (
    <details id="lancer-parcours" className="studioSetup" open={open} onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Lancer un parcours</summary>
      {children}
    </details>
  );
}
