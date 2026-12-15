"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Check, CheckCheck, Clock3, Route, Users, X } from "lucide-react";
import { daysUntil, formatRelativeDueDate } from "@/lib/urgency";
import { upcomingEvents, taskMatchesFilter, type DashboardTask, type DashboardRequest, type DashboardActivity, type DashboardFilter } from "./dashboardModel";
import { useRouter } from "next/navigation";
import { Montpellier } from "@/components/pilot/Montpellier";
import { dateKey, restriction, shortDate, type DateEdit } from "@/lib/pilotPlanning";
import { WeekStrip, weekday } from "./WeekStrip";
import { StageReview } from "./events/JourneyBoard";
import { scheduleStages } from "./events/schedule";
import { CompleteDashboardTask } from "./CompleteDashboardTask";

const FILTERS: DashboardFilter[] = ["all", "mine", "overdue", "soon", "requests", "unassigned"];
const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Date(date).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", ...options });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();

export type DashboardWorkspaceProps = {
  firstName: string; today: string; admin: boolean; employeeCount: number;
  tasks: DashboardTask[]; requests: DashboardRequest[]; activity: DashboardActivity[];
  overdueCount: number; soonCount: number; initialFilter?: string; onboarding?: ReactNode; copilot: ReactNode;
  preview?: boolean; teamNames?: string[]; organizationName?: string; nextArrival?: { name: string; date: string };
};

function EventDrawer({ task, tasks, today, onClose, preview }: { task: DashboardTask; tasks: DashboardTask[]; today: Date; onClose: () => void; preview?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { element?.close(); opener?.focus(); };
  }, []);
  return <dialog ref={dialog} className="fil-drawer" aria-labelledby="fil-drawer-title" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="fil-drawer-inner"><button autoFocus type="button" className="fil-drawer-close" aria-label="Fermer le parcours" onClick={onClose}><X size={20}/></button>
      <p className="fil-eyebrow">{task.eventLabel}</p><h2 id="fil-drawer-title">{task.employeeName}</h2>
      <p className="fil-drawer-intro">Prochaine étape : {task.label}</p>
      <dl><div><dt>Échéance</dt><dd>{dateLabel(task.dueDate, { day: "numeric", month: "long", year: "numeric" })}</dd></div><div><dt>Responsable</dt><dd>{task.assignedName || "À assigner"}</dd></div></dl>
      <h3>Étapes ouvertes</h3><ul className="fil-drawer-steps">{tasks.filter(item => item.eventId === task.eventId).slice(0, 8).map(item => <li key={item.id}><Clock3 size={17}/><div><p>{item.label}</p><small>{formatRelativeDueDate(new Date(item.dueDate), today)}</small></div></li>)}</ul>
      {preview ? <><p className="fil-drawer-intro">Données fictives. Dans votre espace connecté, ce panneau ouvre le parcours et la fiche du salarié.</p><button type="button" className="fil-primary" onClick={onClose}>Revenir au tableau de bord</button></> : <><Link href={`/dashboard/events/${task.eventId}`} className="fil-primary">Ouvrir le parcours complet</Link><Link href={`/dashboard/employees/${task.employeeId}`} className="fil-drawer-link">Voir la fiche salarié</Link></>}
    </div>
  </dialog>;
}

function ActivityDrawer({ activity, onClose }: { activity: DashboardActivity[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const opener = document.activeElement as HTMLElement | null; const element = dialog.current; element?.showModal(); return () => { element?.close(); opener?.focus(); }; }, []);
  return <dialog ref={dialog} className="fil-drawer" aria-labelledby="fil-activity-title" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}><div className="fil-drawer-inner"><button autoFocus type="button" className="fil-drawer-close" aria-label="Fermer l’activité" onClick={onClose}><X size={20}/></button><p className="fil-eyebrow">Activité récente</p><h2 id="fil-activity-title">Dernières actions</h2><ul className="fil-drawer-steps">{activity.map(entry => <li key={entry.id}><CheckCheck size={17}/><div><p>{entry.label}</p><small>{dateLabel(entry.date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{entry.actor ? ` · ${entry.actor}` : ""}</small></div></li>)}</ul>{!activity.length ? <p className="fil-drawer-intro">Les premières actions apparaîtront ici.</p> : null}</div></dialog>;
}

function RequestDrawer({ request, onClose }: { request: DashboardRequest; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; const opener = document.activeElement as HTMLElement | null; element?.showModal(); return () => { element?.close(); opener?.focus(); }; }, []);
  return <dialog ref={dialog} className="fil-drawer" aria-labelledby="fil-request-title" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}><div className="fil-drawer-inner"><button autoFocus className="fil-drawer-close" type="button" aria-label="Fermer la demande" onClick={onClose}><X size={20}/></button><p className="fil-eyebrow">Congés & absences · Démonstration</p><h2 id="fil-request-title">{request.employeeName}</h2><p className="fil-drawer-intro">Du {dateLabel(request.startDate, { day: "numeric", month: "long" })} au {dateLabel(request.endDate, { day: "numeric", month: "long" })}. Dans votre espace connecté, la demande s’ouvre dans Congés & absences pour examiner le dossier avant de décider.</p><button type="button" className="fil-primary" onClick={onClose}>Revenir au tableau de bord</button></div></dialog>;
}

function TaskRow({ task, today, onOpen, preview, onComplete,changeDate,drag }: { changeDate:()=>void;drag:(s?:DashboardTask)=>void; task: DashboardTask; today: Date; onOpen: () => void; preview?: boolean; onComplete: () => void }) {
  const days = daysUntil(new Date(task.dueDate), today);
  const deadline = days < 0 ? days === -1 ? "Hier" : `Il y a ${Math.abs(days)} jours` : days === 0 ? "Aujourd’hui" : days === 1 ? "Demain" : dateLabel(task.dueDate, { day: "numeric", month: "short" });
  const movable=!!task.schedule&&!restriction(task.schedule);
  return <li className="fil-task" draggable={movable} onDragStart={e=>{if(!movable)return;e.dataTransfer.setData("text/plain",task.label);e.dataTransfer.effectAllowed="move";drag(task)}} onDragEnd={()=>drag()}>
    {preview ? <button type="button" className="fil-task-check" onClick={onComplete} aria-label={`Marquer comme fait dans la démonstration : ${task.label}`}><Check size={13}/></button> : task.canComplete && !task.proofRequired ? <CompleteDashboardTask id={task.id} label={task.label}/> : <Link href={`/dashboard/events/${task.eventId}`} className="fil-task-open" aria-label={`Ouvrir : ${task.label}`}><Route size={17}/></Link>}
    <div className="fil-task-body"><button type="button" onClick={onOpen} className="fil-task-title">{task.label}</button><p className="fil-task-meta">{preview ? <span>{task.employeeName}</span> : <Link href={`/dashboard/employees/${task.employeeId}`}>{task.employeeName}</Link>}<span>·</span><span>{task.eventLabel}</span></p><p className="fil-assignee"><span className="fil-avatar">{task.assignedName ? initials(task.assignedName) : "?"}</span>{task.isMine ? "Vous" : task.assignedName?.split(" ")[0] || "Responsable à assigner"}{task.proofRequired ? <span>· Pièce attendue</span> : null}</p></div>
    {movable?<button onClick={changeDate} aria-label={`Changer l’échéance de ${task.label}, ${deadline}`} className={`fil-deadline ${days < 0 ? "is-late" : "is-soon"}`}>{deadline}</button>:
    <span className={`fil-deadline ${days < 0 ? "is-late" : "is-soon"}`}>{deadline}</span>}
  </li>;
}

function RequestRow({ request, preview, onOpen }: { request: DashboardRequest; preview?: boolean; onOpen: () => void }) {
  const label = request.justification ? "Examiner un justificatif" : preview ? "Valider une demande de congés" : "Examiner une demande d’absence";
  return <li className="fil-task">{preview ? <button type="button" className="fil-task-check" onClick={onOpen} aria-label={`Examiner la demande de ${request.employeeName}`}><Check size={13}/></button> : <Link href="/dashboard/absences" className="fil-task-check" aria-label={`Examiner la demande de ${request.employeeName}`}><Check size={13}/></Link>}<div className="fil-task-body">{preview ? <button type="button" onClick={onOpen} className="fil-task-title">{label}</button> : <Link href="/dashboard/absences" className="fil-task-title">{label}</Link>}<p className="fil-task-meta"><span>{request.employeeName}</span><span>·</span><span>Du {dateLabel(request.startDate, { day: "numeric" })} au {dateLabel(request.endDate, { day: "numeric", month: "long" })}</span></p><p className="fil-assignee"><span className="fil-avatar">{preview ? "AE" : "RH"}</span>{preview ? "Vous" : "À examiner par un administrateur"}</p></div><span className="fil-deadline is-request">{preview ? "À valider" : "À examiner"}</span></li>;
}

export function DashboardWorkspace(props: DashboardWorkspaceProps) {
  const { firstName, admin, requests, employeeCount, activity, onboarding, copilot } = props;
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<DashboardRequest | null>(null);
  const [showActivity, setShowActivity] = useState(false);
  const tasks = props.tasks.filter(task => !completedIds.includes(task.id));
  const today = new Date(props.today);
  const overdueCount = props.preview ? tasks.filter(task => daysUntil(new Date(task.dueDate), today) < 0).length : props.overdueCount;
  const soonCount = props.preview ? tasks.filter(task => { const days = daysUntil(new Date(task.dueDate), today); return days >= 0 && days <= 7; }).length : props.soonCount;
  const activeEventCount = new Set(tasks.map(task => task.eventId)).size;
  const [filter, setFilter] = useState<DashboardFilter>(FILTERS.includes(props.initialFilter as DashboardFilter) ? props.initialFilter as DashboardFilter : "all");
  const [expanded, setExpanded] = useState(false);
  const [horizon, setHorizon] = useState(7);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const router=useRouter();
  const [picked,setPicked]=useState<string|null>(null);
  const [owner,setOwner]=useState("");
  const [moving,drag]=useState<DashboardTask>();
  const [review,setReview]=useState<{task:DashboardTask;to:string}>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const day=dateKey(today);
  const owners=Array.from(new Set(tasks.flatMap(t=>t.assignedName?[t.assignedName]:[]))).sort();
  const assigned=owner&&owners.includes(owner)?tasks.filter(t=>t.assignedName===owner):tasks;
  const chooseDay=(value:string|null)=>{setPicked(value);setFilter("all");setExpanded(true)};
  const openDate=(task:DashboardTask,to:string)=>{drag(undefined);setReview({task,to});setNotice("")};
  const saveDate=async(edits:DateEdit[])=>{
    if(!review||busy)return;
    setBusy(true);
    try{
      const result=await scheduleStages(review.task.eventId,edits);
      if("error" in result){setNotice(result.error);return}
      setReview(undefined);setNotice("Planning mis à jour.");router.refresh();
    }catch{setNotice("Vérifiez votre connexion et actualisez le planning.")}
    finally{setBusy(false)}
  };
  const siblingTasks=tasks.filter(t=>t.eventId===review?.task.eventId&&t.schedule);
  const events = upcomingEvents(assigned, horizon, today);
  const selected = tasks.find(task => task.id === selectedId);
  const filteredTasks = assigned.filter(task => (!picked||dateKey(new Date(task.dueDate))===picked)&&taskMatchesFilter(task, filter, today));
  const filteredRequests = !picked && !owner && (filter === "all" || filter === "requests") ? requests : [];
  const rows = [
    ...filteredTasks.map(task => ({ kind: "task" as const, task, order: daysUntil(new Date(task.dueDate), today) < 0 ? 0 : task.assignedName === null ? 1 : 3 })),
    ...filteredRequests.map(request => ({ kind: "request" as const, request, order: 2 })),
  ].sort((a, b) => a.order - b.order);
  const visible = expanded ? rows : rows.slice(0, 5);
  const unassigned = tasks.filter(task => task.assignedName === null).length;
  const changeFilter = (next: DashboardFilter) => { setFilter(next);setPicked(null);setOwner("");setExpanded(false); };
  const filterLabel = ({ all: "Priorités", mine: "Mes actions", overdue: "Actions en retard", soon: "Échéances proches", requests: "Demandes", unassigned: "À assigner" } as const)[filter];
  return <div className="dashboard-fil">
    <section className="fil-greeting"><div><h1 data-tour="dashboard-attention">Bonjour{firstName ? ` ${firstName}` : ""}<span>.</span></h1>
      <p className="fil-today">{dateLabel(props.today, {weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p></div>
      <Montpellier day={weekday(picked||day)}/></section>
    <WeekStrip today={day} items={assigned} picked={picked} onSelect={chooseDay} task={moving} drop={openDate} owner={owners.includes(owner)?owner:""} owners={owners} onOwner={value=>{setOwner(value);setFilter("all");setExpanded(true)}}/>
    {review?.task.schedule&&<StageReview key={review.task.id} stage={review.task.schedule} initial={review.to} today={day} message={notice} pending={busy} canEdit={admin}
      row={{id:review.task.eventId,name:review.task.employeeName,person:review.task.employeeId,key:"",title:review.task.eventLabel,start:review.task.eventStart||day,stages:siblingTasks.map(t=>t.schedule!)}}
      select={s=>openDate(siblingTasks.find(t=>t.id===s.id)!,s.date)} close={()=>{if(!busy){setReview(undefined);setNotice("")}}} save={saveDate}/>}
    {!review&&notice&&<p role="status">{notice}</p>}
    {employeeCount === 0 ? onboarding : null}
    <div className="fil-body-grid"><section className="fil-panel fil-journeys"><div className="fil-panel-head"><div><h2>Prochaines étapes</h2></div><div className="fil-segment" aria-label="Période des prochaines étapes">{[7, 30].map(days => <button key={days} type="button" className={horizon === days ? "active" : ""} onClick={() => setHorizon(days)} aria-pressed={horizon === days}>{days === 7 ? "7 jours" : "30 jours"}</button>)}</div></div>
      <div className="fil-timeline"><div className="fil-timeline-caption"><span>Du {dateLabel(props.today, { day: "numeric", month: "short" })} au {dateLabel(new Date(today.getTime() + (horizon - 1) * 86400000).toISOString(), { day: "numeric", month: "short" })}</span><span className="fil-live-pill">{events.length} événements à suivre</span></div>{events.length ? <><svg className="fil-thread" viewBox="0 0 600 45" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 18C70 18 70 30 140 30S215 9 280 9S390 25 450 25S530 2 615 6"/></svg><ol className="fil-event-columns">{events.slice(0, 3).map(task => <li key={task.eventId} className="fil-event-column"><p className="fil-event-date">{dateLabel(task.dueDate, { day: "2-digit" })}<span>{dateLabel(task.dueDate, { month: "short" })}</span></p><button type="button" className="fil-event-card" onClick={() => setSelectedId(task.id)} aria-label={`Ouvrir le parcours de ${task.employeeName}`}><span className="fil-event-kind">{task.eventLabel.toLowerCase().includes("visite") ? <CalendarDays size={13}/> : task.eventLabel.toLowerCase().includes("essai") ? <Clock3 size={13}/> : <Users size={13}/>}<span>{task.eventLabel.toLowerCase().includes("essai") ? "Fin d’essai" : task.eventLabel.toLowerCase().includes("embauche") ? "Arrivée" : task.eventLabel}</span></span><span className="fil-event-person"><span className="fil-avatar">{initials(task.employeeName)}</span><strong>{task.employeeName}</strong></span><p className="fil-event-action">{task.label}</p></button><span className="fil-thread-dot"/><p className="fil-event-owner"><Clock3 size={12}/>{task.previewStatus || `${tasks.filter(item => item.eventId === task.eventId).length} étape${tasks.filter(item => item.eventId === task.eventId).length === 1 ? "" : "s"} à suivre`}</p></li>)}</ol></> : <div className="fil-timeline-empty"><CalendarDays size={30}/><h3>Aucune étape prévue</h3><p>Aucune étape ouverte sur cette période dans vos parcours enregistrés.</p><Link href={employeeCount === 0 && admin ? "/dashboard/employees/new" : "/dashboard/events"}>{employeeCount === 0 && admin ? "Ajouter un salarié" : "Voir les parcours"}</Link></div>}</div>
      <div className="fil-panel-foot"><span>{events.length > 3 ? `${events.length - 3} autre${events.length > 4 ? "s" : ""} parcours dans le calendrier.` : "Toutes les étapes de la période sont affichées."}</span><Link href="/dashboard/calendar">Ouvrir le calendrier</Link></div></section>
    <section className="fil-panel fil-priorities"><div className="fil-panel-head"><div><h2>{picked?shortDate(picked):"À traiter"}</h2></div><span className="fil-counter">{rows.length} action{rows.length === 1 ? "" : "s"}</span></div>
      <div className="fil-task-filters" role="group" aria-label="Filtrer les priorités">
        {overdueCount>0&&<button type="button" className={filter==="overdue"?"active":""} aria-pressed={filter==="overdue"} onClick={()=>changeFilter("overdue")}>En retard <span>{overdueCount}</span></button>}
        <button type="button" className={filter==="soon"?"active":""} aria-pressed={filter==="soon"} onClick={()=>changeFilter("soon")}>Sous 7 jours <span>{soonCount}</span></button>{(["all", "mine", ...(admin ? ["requests"] : [])] as DashboardFilter[]).map(item => <button type="button" key={item} className={filter === item && !picked && !owner ? "active" : ""} aria-pressed={filter === item && !picked && !owner} onClick={() => changeFilter(item)}>{item === "all" ? "Priorités" : item === "mine" ? "Mes actions" : `Demandes (${requests.length})`}</button>)}{unassigned > 0 ? <button type="button" className={filter === "unassigned" ? "active" : ""} aria-pressed={filter === "unassigned"} onClick={() => changeFilter("unassigned")}>À assigner <span>{unassigned}</span></button> : null}</div>
      <div className="sr-only" aria-live="polite">{filterLabel} · {rows.length} résultat{rows.length === 1 ? "" : "s"}</div><ul className="fil-tasks">{visible.map(row => row.kind === "task" ? <TaskRow drag={drag} changeDate={()=>openDate(row.task,dateKey(new Date(row.task.dueDate)))} key={row.task.id} task={row.task} today={today} preview={props.preview} onComplete={() => setCompletedIds(ids => [...ids, row.task.id])} onOpen={() => setSelectedId(row.task.id)}/> : <RequestRow key={`absence-${row.request.id}`} request={row.request} preview={props.preview} onOpen={() => setSelectedRequest(row.request)}/>)}{rows.length === 0 ? <li className="fil-tasks-empty"><CheckCheck size={22}/><p>{filter === "requests" ? "Aucune demande à examiner." : "Aucune étape à traiter."}</p></li> : null}</ul>
      <div className="fil-panel-foot"><span>{expanded ? `${visible.length} points affichés` : `${visible.length} sur ${rows.length}`}</span>{rows.length > 5 ? <button type="button" onClick={() => setExpanded(!expanded)}>{expanded ? "Réduire la liste" : "Voir toutes les actions"}</button> : <Link href={filter === "requests" ? "/dashboard/absences" : "/dashboard/events"}>Ouvrir les dossiers</Link>}</div></section></div>
    <div className="fil-copilot" id="copilote">{copilot}</div>
    <section className="fil-bottom-grid">{admin ? <div className="fil-activity"><div className="fil-section-header"><h2>Activité récente</h2><button type="button" onClick={() => setShowActivity(true)}>Voir l’activité</button></div>{activity.length ? <ul>{activity.slice(0, 1).map(entry => <li key={entry.id}><span className="fil-activity-icon"><Check size={15}/></span><div><p>{entry.label}</p><small>{dateLabel(entry.date, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{entry.actor ? ` · ${entry.actor}` : ""}</small></div></li>)}</ul> : <p className="fil-bottom-empty">Les premières actions de votre organisation apparaîtront ici.</p>}</div> : null}<div className="fil-team"><div className="fil-section-header"><h2>Votre équipe</h2><Link href="/dashboard/employees">Voir les salariés</Link></div><div className="fil-team-pulse"><div className="fil-team-avatars" aria-label="Aperçu des salariés">{(props.teamNames || []).slice(0, 3).map((name, index) => <span key={`${index}-${name}`} className="fil-avatar" title={name}>{initials(name)}</span>)}{employeeCount > (props.teamNames || []).slice(0, 3).length ? <span className="fil-avatar">+{employeeCount - (props.teamNames || []).slice(0, 3).length}</span> : null}</div><div><p>{employeeCount} salarié{employeeCount === 1 ? "" : "s"} · {activeEventCount} parcours en cours</p><small>{props.nextArrival ? `Une arrivée prévue le ${dateLabel(props.nextArrival.date, { day: "numeric", month: "long" })}.` : "Aucune arrivée prévue dans les 30 jours."}</small></div></div></div></section>
    <p className="fil-bottom-note">RH Pilot · {props.organizationName}</p>
    {selectedRequest ? <RequestDrawer request={selectedRequest} onClose={() => setSelectedRequest(null)}/> : null}
    {showActivity ? <ActivityDrawer activity={activity} onClose={() => setShowActivity(false)}/> : null}
    {selected ? <EventDrawer key={selected.id} task={selected} tasks={tasks} today={today} preview={props.preview} onClose={() => setSelectedId(null)}/> : null}
  </div>;
}
