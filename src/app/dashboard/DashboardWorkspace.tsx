"use client";
import { useState, type ReactNode, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Skyline } from "@/components/pilot/Montpellier";
import { Face, Icon, PageTop, theme, longDay, dateText } from "@/components/atelier/Studio";
import { Panel } from "@/components/atelier/Panel";
import { dateKey, asDay, restriction, shortDate, type DateEdit } from "@/lib/pilotPlanning";
import {
  taskMatchesFilter,
  type DashboardTask,
  type DashboardRequest,
  type DashboardActivity,
  type DashboardFilter,
} from "./dashboardModel";
import { WeekStrip, WeekOff, type Choice } from "./WeekStrip";
import { StageReview } from "./events/JourneyBoard";
import { scheduleStages } from "./events/schedule";
import { CompleteDashboardTask } from "./CompleteDashboardTask";
import { TaskEditor } from "./TaskEditor";
export type DashboardWorkspaceProps = {
  firstName: string;
  today: string;
  admin: boolean;
  employeeCount: number;
  tasks: DashboardTask[];
  requests: DashboardRequest[];
  activity: DashboardActivity[];
  overdueCount: number;
  soonCount: number;
  initialFilter?: string;
  onboarding?: ReactNode;
  copilot?: ReactNode;
  preview?: boolean;
  teamNames?: string[];
  organizationName?: string;
  nextArrival?: { name: string; date: string };
  members?: Choice[];
  journeys?: Choice[];
  currentId?: string;
};
const taskDay = (task: DashboardTask) => task.day || dateKey(new Date(task.dueDate));
const labels: Record<DashboardFilter, string> = {
  all: "Toutes les tâches",
  mine: "Mes tâches",
  soon: "Sous 7 jours",
  overdue: "En retard",
  unassigned: "À assigner",
  requests: "Demandes en attente",
};
function Inbox({ requests }: { requests: DashboardRequest[] }) {
  const q = requests[0],
    href = q ? "/dashboard/absences?demande=" + encodeURIComponent(q.id) : "/dashboard/absences";
  const start = q ? dateKey(new Date(q.startDate)) : "",
    end = q ? dateKey(new Date(q.endDate)) : "";
  return (
    <aside className="requestReview pine">
      <div className="row between">
        <h3>Congés</h3>
        <Link href="/dashboard/absences" aria-label="Ouvrir les congés et absences" className="tool">
          <Icon name="expand" />
        </Link>
      </div>
      {q ? (
        <>
          <Link className="requestWho" href={href}>
            <Face id={q.employeeId || q.id} size={43} />
            <span>
              <b>{q.employeeName}</b>
              <small>{q.justification ? "Justificatif à examiner" : "En attente"}</small>
            </span>
          </Link>
          <p>{start === end ? longDay(start) : `Du ${dateText(start)} au ${dateText(end)}`}</p>
          <WeekOff from={start} to={end} />
          <p className="explain">
            {requests.length === 1 ? "Une demande à examiner." : `${requests.length} demandes à examiner.`}
          </p>
          <div className="requestButtons">
            <Link className="approval" href={href}>
              {q.justification ? "Vérifier la pièce" : "Examiner la demande"}
            </Link>
            <Link href="/dashboard/absences">Tout voir</Link>
          </div>
        </>
      ) : (
        <>
          <p className="quiet">
            <Icon name="tickAll" /> Aucune demande en attente.
          </p>
          <div className="requestButtons">
            <Link href={href}>Voir les absences</Link>
          </div>
        </>
      )}
    </aside>
  );
}
export function DashboardWorkspace(props: DashboardWorkspaceProps) {
  const { firstName, admin, requests, activity, onboarding, members = [], journeys = [], currentId, preview } = props;
  const router = useRouter(),
    today = dateKey(new Date(props.today));
  const [picked, pick] = useState(today),
    [owner, setOwner] = useState(""),
    [tab, select] = useState(0);
  const [scope, setScope] = useState<DashboardFilter | null>(
    Object.prototype.hasOwnProperty.call(labels, props.initialFilter || "")
      ? (props.initialFilter as DashboardFilter)
      : null,
  );
  const [panel, setPanel] = useState<"new" | "history" | DashboardTask | null>(null);
  const [moving, drag] = useState<DashboardTask>(),
    [review, setReview] = useState<{ task: DashboardTask; to: string }>();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [completed, toggle] = useState<string[]>([]);
  const tasks = props.tasks
    .map((t) => (completed.includes(t.id) ? { ...t, done: true } : t))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const owners = members.length
    ? members
    : Array.from(
        new Map(
          tasks
            .filter((t) => t.assignedName)
            .map((t) => [t.ownerId || t.assignedName!, { id: t.ownerId || t.assignedName!, name: t.assignedName! }]),
        ).values(),
      );
  const assigned = owner ? tasks.filter((t) => (t.ownerId || t.assignedName || "unassigned") === owner) : tasks;
  const list = assigned
    .filter((t) => (scope ? !t.done && taskMatchesFilter(t, scope, new Date(props.today)) : taskDay(t) === picked))
    .sort((a, b) => Number(!!a.done) - Number(!!b.done));
  const pending = list.filter((t) => !t.done);
  const ahead = assigned.filter((t) => !t.done && taskDay(t) > picked);
  const choose = (day: string) => {
    pick(day);
    setScope(null);
    select(0);
  };
  const openDate = (task: DashboardTask, to: string) => {
    drag(undefined);
    setReview({ task, to });
    setNotice("");
  };
  const saveDate = async (edits: DateEdit[]) => {
    if (!review || busy) return;
    setBusy(true);
    try {
      const result = await scheduleStages(review.task.eventId, edits);
      if ("error" in result) {
        setNotice(result.error);
        return;
      }
      choose(edits.find((e) => e.id === review.task.id)?.to || edits[0].to);
      setReview(undefined);
      setNotice("Planning mis à jour.");
      router.refresh();
    } catch {
      setNotice("Vérifiez votre connexion et actualisez le planning.");
    } finally {
      setBusy(false);
    }
  };
  const siblings = tasks.filter((t) => t.eventId === review?.task.eventId && t.schedule);
  const renderTask = (t: DashboardTask, future = false) => {
    const movable = !!t.schedule && !restriction(t.schedule),
      href = `/dashboard/employees/${t.employeeId}?parcours=${t.eventId}&etape=${t.id}`;
    const person = (
      <>
        {t.assignedName ? <Face id={t.ownerId || t.assignedName} size={25} /> : <Icon name="person" />}
        <span>{t.assignedName?.split(" ")[0] || "À assigner"}</span>
      </>
    );
    return (
      <div key={t.id} className={`dayTask ${theme(t.eventLabel)} ${t.done ? "isDone" : ""}`}>
        {future ? (
          <button className="taskDate" onClick={() => choose(taskDay(t))}>
            {shortDate(taskDay(t))}
          </button>
        ) : preview ? (
          <button
            className={"check" + (t.done ? " checked" : "")}
            onClick={() => toggle((s) => (s.includes(t.id) ? s.filter((id) => id !== t.id) : [...s, t.id]))}
            aria-label={t.label}
          >
            <Icon name="tick" />
          </button>
        ) : t.done ? (
          <Link className="check checked" aria-label={"Terminée · " + t.label} href={href}>
            <Icon name="tick" />
          </Link>
        ) : t.canComplete && !t.proofRequired ? (
          <CompleteDashboardTask id={t.id} label={t.label} />
        ) : (
          <Link
            href={"/dashboard/events/" + t.eventId + "#task-" + t.id}
            aria-label={"Ouvrir le parcours · " + t.label}
            className="studioProof"
          >
            <Icon name={t.proofRequired ? "file" : "route"} />
          </Link>
        )}
        <Link
          href={preview ? "/#journee" : href}
          className="taskLink"
          draggable={movable}
          onDragStart={(e) => {
            if (!movable) return;
            e.dataTransfer.setData("text/plain", t.id);
            drag(t);
          }}
          onDragEnd={() => drag(undefined)}
        >
          <Face id={t.employeeId} size={40} />
          <span>
            <strong>{t.label}</strong>
            <small>
              {t.employeeName}
              <i />
              <span>
                {scope ? shortDate(taskDay(t)) + " · " : ""}
                {t.eventLabel}
                {t.proofRequired && !t.done ? " · Pièce requise" : ""}
              </span>
            </small>
          </span>
        </Link>
        {admin && !preview && !t.done ? (
          <button className="ownerPick" onClick={() => setPanel(t)} aria-label={"Changer de responsable · " + t.label}>
            {person}
            <Icon name="down" />
          </button>
        ) : (
          <span className="ownerPick">{person}</span>
        )}
        {movable ? (
          <button
            className="grabTask"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", t.id);
              drag(t);
            }}
            onDragEnd={() => drag(undefined)}
            onClick={() => openDate(t, taskDay(t))}
            aria-label={"Déplacer la tâche " + t.label}
            title="Changer la date"
          >
            <Icon name="drag" />
          </button>
        ) : (
          <span className="grabSpace" />
        )}
      </div>
    );
  };
  return (
    <>
      <PageTop title="Tableau de bord" icon="overview">
        {admin ? (
          <>
            <button className="add" aria-label="Ajouter une tâche" onClick={() => setPanel("new")}>
              <Icon name="plus" />
              <span>Ajouter une tâche</span>
            </button>
            <button className="tool" aria-label="Activité récente" onClick={() => setPanel("history")}>
              <Icon name="history" />
            </button>
          </>
        ) : null}
      </PageTop>
      <div id="board">
        <div
          className="morning arrive"
          style={
            {
              "--tram": Math.max(-180, Math.min(190, ((+asDay(picked) - +asDay(today)) / 86400000) * 6)) + "px",
            } as CSSProperties
          }
        >
          <div className="greeting">
            <div className="greetingType">
              <h2>
                Bonjour{firstName ? " " + firstName : ""}
                <span>.</span>
              </h2>
              <p>
                {longDay(today)} {today.slice(0, 4)}
              </p>
            </div>
            <Skyline />
          </div>
          <WeekStrip
            day={picked}
            today={today}
            choose={choose}
            owner={owner}
            setOwner={(v) => {
              setOwner(v);
              select(0);
            }}
            owners={owners}
            tasks={assigned}
            dragging={!!moving}
            drop={(d) => {
              if (moving && taskDay(moving) !== d) openDate(moving, d);
            }}
          />
          {notice && !review ? <p role="status">{notice}</p> : null}
          <div className="dayLayout">
            <div className="todayList">
              <div className="row between dayHead">
                <h3>{scope ? labels[scope] : longDay(picked)}</h3>
                {scope ? (
                  <button className="inPlan" onClick={() => choose(today)}>
                    Aujourd’hui
                  </button>
                ) : (
                  <Link className="inPlan" aria-label="Voir le planning" href={"/dashboard/events?jour=" + picked}>
                    <Icon name="timeline" />
                    <span>Voir le planning</span>
                  </Link>
                )}
              </div>
              {scope === "requests" && admin ? (
                <div className="studioLinks">
                  {requests.map((q) => (
                    <Link key={q.id} href={"/dashboard/absences?demande=" + q.id}>
                      {q.employeeName} · {dateText(q.startDate)}
                      <Icon name="right" />
                    </Link>
                  ))}
                  {!requests.length ? "Aucune demande en attente." : null}
                </div>
              ) : (
                <>
                  {list.length && !scope ? (
                    <div className="tabs dayTabs">
                      {["Toutes", "À faire", "Terminées"].map((l, i) => (
                        <button key={l} aria-pressed={tab === i} onClick={() => select(i)}>
                          {l}
                          <span>{[list.length, pending.length, list.length - pending.length][i]}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="taskFlow">
                    {list.some((t) => tab === 0 || !!t.done === (tab === 2)) ? (
                      list.filter((t) => tab === 0 || !!t.done === (tab === 2)).map((t) => renderTask(t))
                    ) : (
                      <div className="quiet">
                        <Icon name={tab === 2 ? "clock" : "tickAll"} />
                        {scope
                          ? "Aucune tâche pour ce filtre."
                          : !list.length
                            ? "Aucune échéance ce jour-là."
                            : tab === 2
                              ? "Aucune étape terminée."
                              : "Tout est fait pour cette journée."}
                      </div>
                    )}
                  </div>
                  {!scope && ahead.length ? (
                    <div className="upNext">
                      <h4>À suivre</h4>
                      {ahead.slice(0, 3).map((t) => renderTask(t, true))}
                    </div>
                  ) : null}
                </>
              )}
              <div className="studioFilters">
                {(["overdue", "soon", "mine", "all"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => {
                      setScope(f);
                      select(0);
                    }}
                    aria-pressed={scope === f}
                  >
                    {f === "soon" ? "Sous 7 jours" : labels[f]}
                    {f === "overdue" ? " · " + props.overdueCount : f === "soon" ? " · " + props.soonCount : ""}
                  </button>
                ))}
              </div>
            </div>
            {admin ? (
              <Inbox requests={requests} />
            ) : (
              <aside className="requestReview">
                <h3>Mes échéances</h3>
                <p>{tasks.filter((t) => t.isMine && !t.done).length} à traiter</p>
                <Link className="inPlan" href="/dashboard/calendar">
                  Voir le calendrier <Icon name="arrow" />
                </Link>
              </aside>
            )}
          </div>
          {onboarding ? (
            <details className="studioSetup" open={!props.employeeCount}>
              <summary>Configuration de l’espace</summary>
              {onboarding}
            </details>
          ) : null}
        </div>
      </div>
      {panel ? (
        <Panel
          title={
            panel === "new" ? "Ajouter une tâche" : panel === "history" ? "Activité récente" : "Changer de responsable"
          }
          onClose={() => setPanel(null)}
        >
          {panel === "history" ? (
            <div className="studioLinks">
              {activity.map((a) => (
                <p key={a.id}>
                  {a.label}
                  <small>
                    {a.actor} ·{" "}
                    {new Date(a.date).toLocaleString("fr-FR", {
                      dateStyle: "short",
                      timeStyle: "short",
                      timeZone: "Europe/Paris",
                    })}
                  </small>
                </p>
              ))}
              {!activity.length ? "Aucune activité récente." : null}
            </div>
          ) : panel === "new" && !journeys.length ? (
            <div className="studioLinks">
              <p>Les tâches sont rattachées à un parcours salarié.</p>
              <Link href={props.employeeCount ? "/dashboard/events" : "/dashboard/employees/new"}>
                {props.employeeCount ? "Créer un parcours" : "Ajouter un salarié"}
                <Icon name="right" />
              </Link>
            </div>
          ) : (
            <TaskEditor
              task={panel === "new" ? undefined : { id: panel.id, label: panel.employeeName + " · " + panel.label }}
              owner={panel === "new" ? currentId : panel.ownerId}
              journeys={journeys}
              day={picked}
              members={members}
              onSaved={(date) => {
                setPanel(null);
                if (date) {
                  setOwner("");
                  choose(date);
                }
                router.refresh();
              }}
            />
          )}
        </Panel>
      ) : null}
      {review?.task.schedule ? (
        <StageReview
          key={review.task.id}
          stage={review.task.schedule}
          initial={review.to}
          today={today}
          message={notice}
          pending={busy}
          canEdit={admin}
          row={{
            id: review.task.eventId,
            name: review.task.employeeName,
            person: review.task.employeeId,
            key: "",
            title: review.task.eventLabel,
            start: review.task.eventStart || today,
            stages: siblings.map((t) => t.schedule!),
          }}
          select={(s) => openDate(siblings.find((t) => t.id === s.id)!, s.date)}
          close={() => {
            if (!busy) {
              setReview(undefined);
              setNotice("");
            }
          }}
          save={saveDate}
        />
      ) : null}
    </>
  );
}
