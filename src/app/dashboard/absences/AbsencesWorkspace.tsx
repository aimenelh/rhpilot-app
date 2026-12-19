"use client";

import { PageTop, Face, Icon, Art, dateText } from "@/components/atelier/Studio";
import { Attendance } from "../calendar/Attendance";
import { leavePalette, type PresenceLeave, type DayRange, type Milestone } from "@/lib/presence";
import { WeekOff } from "../WeekStrip";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { busiestDay, employed, type LeaveSpan } from "@/lib/absenceCoverage";
import { dateKey as parisDay } from "@/lib/pilotPlanning";
import { type CSSProperties, FormEvent, ReactNode, useRef, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { LeaveEstimate } from "@/components/espace/LeaveEstimate";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Loader2, Pencil, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAskDialog, type AskOptions } from "@/components/ui/AskDialog";
import type { VerdictSummary } from "@/lib/hr-rules/server";
import {
  createAbsence,
  deleteAbsence,
  rejectAbsence,
  rejectAbsenceJustification,
  recordAbsenceRecovery,
  updateAbsence,
  uploadAbsenceJustification,
  validateAbsence,
  validateAbsenceJustification,
} from "./actions";

export type Employee = {
  pattern?: import("@/lib/teamSchedule").TeamPattern;
  from: string;
  until: string | null;
  id: string;
  firstName: string;
  lastName: string;
  position: string | null;
};

type Justification = {
  id: string;
  status: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  hasFile: boolean;
  rejectionReason: string | null;
};

export type AbsenceWorkspaceItem = {
  version?: string;
  reviewer?: string;
  id: string;
  employeeId: string;
  employeeName: string;
  employeePosition: string | null;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  justificationRequired: boolean;
  notes: string | null;
  rejectedReason: string | null;
  payrollImpactStatus: string;
  lastWorkedDate: string | null;
  subrogationStartDate: string | null;
  subrogationEndDate: string | null;
  workAccidentDate: string | null;
  returnDate: string | null;
  returnReasonCode: string | null;
  /** Verdict des règles de congés pour une demande en attente. */
  ruleVerdict: VerdictSummary | null;
  /** Dernière décision prise sur une demande gouvernée par une règle. */
  ruleDecision: {
    decision: string;
    decidedBy: string;
    followedRules: boolean;
    hrExplanation: string;
    createdAt: string;
  } | null;
  justification: Justification | null;
};

type ActionResult = { error?: string; success?: string } | undefined;
type Tab = "wait" | "yes" | "all" | "planning" | "list" | "justifications";

type Props = {
  holidays?: import("@/lib/payroll/bulletin/calendar").HolidayOptions;
  initialId?: string;
  view?: string;
  initialDay?: string;
  locations?: { history: import("@/lib/workSites").LocationMap; options: import("@/lib/workSites").LocationOption[] };
  initialSite?: string;
  coverage: PresenceLeave[];
  markers?: Milestone[];
  employees: Employee[];
  absences: AbsenceWorkspaceItem[];
  isAdmin: boolean;
  initialStats: {
    today: number;
    pending: number;
    justificationAttention: number;
    validatedThisMonth: number;
  };
};

const TYPE_META = leavePalette;
const STATUS_META: Record<string, { label: string; className: string }> = {
  TO_VALIDATE: { label: "À valider", className: "bg-amber-50 text-amber-800" },
  TO_PROVIDE_JUSTIFICATION: { label: "Justificatif à fournir", className: "bg-orange-50 text-orange-800" },
  TO_REVIEW_JUSTIFICATION: {
    label: "Justificatif à vérifier",
    className: "bg-brand-primary/10 text-brand-primary-dark",
  },
  VALIDATED: { label: "Validée", className: "bg-accent-teal/10 text-accent-teal" },
  REJECTED: { label: "Refusée", className: "bg-slate-100 text-slate-600" },
};

const JUSTIFICATION_META: Record<string, { label: string; className: string }> = {
  TO_PROVIDE: { label: "À fournir", className: "bg-orange-50 text-orange-800" },
  RECEIVED: { label: "À vérifier", className: "bg-brand-primary/10 text-brand-primary-dark" },
  VALIDATED: { label: "Vérifié", className: "bg-accent-teal/10 text-accent-teal" },
  REJECTED: { label: "Refusé", className: "bg-accent-rose/5 text-accent-rose" },
};

const PAYROLL_META: Record<string, { label: string; className: string }> = {
  PENDING: { label: "Non transmise", className: "bg-slate-100 text-slate-600" },
  READY: { label: "Prête pour la paie", className: "bg-surface-subtle text-ink-soft" },
  INTEGRATED: { label: "Intégrée à la paie", className: "bg-accent-teal/10 text-accent-teal" },
};

function toUtcDate(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

function currentUtcDay() {
  return toUtcDate(parisDay(new Date()));
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(toUtcDate(value));
}

function durationInDays(absence: AbsenceWorkspaceItem) {
  return Math.floor((toUtcDate(absence.endDate).getTime() - toUtcDate(absence.startDate).getTime()) / 86_400_000) + 1;
}

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} Ko` : `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function TypeLabel({ type }: { type: string }) {
  const meta = TYPE_META[type] ?? TYPE_META.OTHER;
  return (
    <span className="flex items-center gap-2 text-sm text-ink-soft">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

function StatusPill({ value }: { value: string }) {
  const meta = STATUS_META[value] ?? { label: value, className: "bg-slate-100 text-slate-600" };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}>{meta.label}</span>
  );
}

function PayrollPill({ value }: { value: string }) {
  const meta = PAYROLL_META[value] ?? { label: value, className: "bg-slate-100 text-slate-600" };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}>{meta.label}</span>
  );
}

function JustificationPill({ absence }: { absence: AbsenceWorkspaceItem }) {
  if (!absence.justificationRequired) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
        Non demandé
      </span>
    );
  }
  const value = absence.justification?.status ?? "TO_PROVIDE";
  const meta = JUSTIFICATION_META[value] ?? { label: value, className: "bg-slate-100 text-slate-600" };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}>{meta.label}</span>
  );
}

export default function AbsencesWorkspace({
  employees,
  absences,
  isAdmin,
  initialStats,
  initialId,
  view,
  initialDay, locations, initialSite,
  markers = [],
  holidays,
  coverage,
}: Props) {
  const { ask, dialog, isOpen: dialogOpen } = useAskDialog();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(
    view === "planning"
      ? "planning"
      : view === "justificatifs"
        ? "justifications"
        : view === "registre"
          ? "list"
          : view === "toutes"
            ? "all"
            : initialId &&
                !absences.some(
                  (a) => a.id === initialId && ["TO_VALIDATE", "TO_REVIEW_JUSTIFICATION"].includes(a.status),
                )
              ? "all"
              : "wait",
  );
  const [picked, select] = useState(initialId);
  const requestPanel = useRef<HTMLDivElement>(null);
  const requests = useRef<HTMLDivElement>(null);
  function openRequest(id: string) {
    select(id);
    if (window.matchMedia("(max-width: 740px)").matches) {
      requestAnimationFrame(() => {
        requestPanel.current?.focus({ preventScroll: true });
        requestPanel.current?.scrollIntoView({ block: "start" });
      });
    }
  }
  const waiting = absences.filter((a) => ["TO_VALIDATE", "TO_REVIEW_JUSTIFICATION"].includes(a.status));
  const letters =
    tab === "wait" ? waiting : tab === "yes" ? absences.filter((a) => a.status === "VALIDATED") : absences;
  const selected = letters.find((a) => a.id === picked) || letters[0];
  const leaveColor = selected && (TYPE_META[selected.type] ?? TYPE_META.OTHER);
  const preview =
    selected && ["TO_VALIDATE", "VALIDATED"].includes(selected.status)
      ? busiestDay(employees, coverage, {
          employeeId: selected.employeeId,
          start: selected.startDate.slice(0, 10),
          end: selected.endDate.slice(0, 10),
          approved: false,
        })
      : null;
  const period = (a: AbsenceWorkspaceItem) =>
    a.startDate === a.endDate ? dateText(a.startDate) : dateText(a.startDate) + " – " + dateText(a.endDate);
  const badge = (a: AbsenceWorkspaceItem) => (
    <span className={"result " + (a.status === "VALIDATED" ? "yes" : a.status === "REJECTED" ? "no" : "wait")}>
      <Icon name={a.status === "VALIDATED" ? "tick" : a.status === "REJECTED" ? "cross" : "clock"} />
      {STATUS_META[a.status]?.label || a.status}
    </span>
  );
  const inbox = tab === "wait" || tab === "yes" || tab === "all";
  const startDay =
    typeof initialDay === "string" && initialDay.length === 10 && parseIsoDateOnly(initialDay) ? initialDay : undefined;
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [focusDay, focus] = useState(startDay || parisDay(new Date()));
  const [editor, changeEditor] = useState<{
    mode: "create" | "edit";
    preset?: DayRange;
    absence: AbsenceWorkspaceItem | null;
  } | null>(
    view === "saisir" && isAdmin
      ? {
          mode: "create",
          absence: null,
          preset: startDay ? { employeeId: "", start: startDay, end: startDay } : undefined,
        }
      : null,
  );
  const currentAbsence = absences.find((a) => a.id === editor?.absence?.id) ?? null;
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  function setEditor(next: typeof editor) {
    if (next) setNotice(null);
    changeEditor(next);
  }
  const [isPending, startTransition] = useTransition();

  const filteredAbsences = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("fr-FR");
    return absences.filter((absence) => {
      if (q && !absence.employeeName.toLocaleLowerCase("fr-FR").includes(q)) return false;
      if (typeFilter !== "ALL" && absence.type !== typeFilter) return false;
      if (statusFilter === "ACTIVE" && absence.status === "REJECTED") return false;
      if (statusFilter !== "ACTIVE" && statusFilter !== "ALL" && absence.status !== statusFilter) return false;
      return true;
    });
  }, [absences, search, statusFilter, typeFilter]);

  function showResult(result: ActionResult, fallback = "Modification enregistrée.") {
    if (result?.error) setNotice({ tone: "error", text: result.error });
    else setNotice({ tone: "success", text: result?.success ?? fallback });
    router.refresh();
  }

  function runAction(action: () => Promise<ActionResult>, fallback?: string, afterSuccess?: () => void) {
    startTransition(async () => {
      try {
        const result = await action();
        showResult(result, fallback);
        if (!result?.error) afterSuccess?.();
      } catch {
        setNotice({ tone: "error", text: "L'action n'a pas pu être réalisée. Réessayez." });
      }
    });
  }

  function confirmDelete(absence: AbsenceWorkspaceItem, afterSuccess?: () => void) {
    if (absence.payrollImpactStatus === "INTEGRATED") {
      setNotice({
        tone: "error",
        text: "Cette absence est déjà intégrée à la paie et ne peut plus être supprimée depuis ce module.",
      });
      return;
    }
    void ask({
      title: "Supprimer cette absence ?",
      description: `Absence de ${absence.employeeName} du ${formatDate(absence.startDate)} au ${formatDate(absence.endDate)}. Cette action est définitive.`,
      confirmLabel: "Supprimer",
      danger: true,
    }).then((answer) => {
      if (answer !== null) runAction(() => deleteAbsence(absence.id), "Absence supprimée.", afterSuccess);
    });
  }

  function reject(absence: AbsenceWorkspaceItem) {
    void ask({
      title: "Refuser cette absence ?",
      description: `Absence de ${absence.employeeName}. Le motif est visible par le salarié dans son espace.`,
      confirmLabel: "Refuser",
      danger: true,
      input: {
        label: "Motif du refus",
        defaultValue:
          absence.ruleVerdict?.outcome === "REFUSE" && absence.ruleVerdict.employeeExplanation
            ? absence.ruleVerdict.employeeExplanation
            : "Absence refusée après vérification RH.",
        required: true,
      },
    }).then((reason) => {
      if (reason) runAction(() => rejectAbsence(absence.id, reason, absence.version));
    });
  }

  const askJustificationRejection = (options: AskOptions) => ask(options);

  return (
    <>
      <PageTop
        title={tab === "planning" ? "Calendrier" : "Congés et absences"}
        icon={tab === "planning" ? "calendar" : "sun"}
      >
        {isAdmin ? (
          <button
            className="add"
            onClick={() =>
              setEditor({
                mode: "create",
                absence: null,
                preset: tab === "planning" ? { employeeId: "", start: focusDay, end: focusDay } : undefined,
              })
            }
            aria-label="Saisir une absence"
          >
            <Icon name="plus" />
            <span>Saisir une absence</span>
          </button>
        ) : null}
      </PageTop>
      <div id="board">
        {dialog}
        {notice && !editor && (
          <div
            className={`flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${notice.tone === "success" ? "border-accent-teal/30 bg-accent-teal/10 text-accent-teal" : "border-accent-rose/30 bg-accent-rose/5 text-accent-rose"}`}
          >
            <div className="flex items-start gap-2.5">
              {notice.tone === "success" ? (
                <Check size={17} className="mt-0.5 shrink-0" />
              ) : (
                <CircleAlert size={17} className="mt-0.5 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fermer"
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {tab === "planning" ? (
          <Attendance
            holidays={holidays}
            coverage={coverage}
            markers={markers}
            employees={employees}
            initialDay={startDay}
            locations={locations} initialSite={initialSite}
            onFocus={focus}
            onRange={(preset) => setEditor({ mode: "create", absence: null, preset })}
            onOpen={(id) => {
              const absence = absences.find((a) => a.id === id);
              if (absence) setEditor({ mode: "edit", absence });
              else router.push("/dashboard/absences?demande=" + id);
            }}
          />
        ) : (
          <div className="office">
            <div className="officeTitle">
              <h2>{inbox ? "Les demandes" : tab === "list" ? "Le registre" : "Les justificatifs"}</h2>
              <Link className="textAction" href="/dashboard/calendar/presences">
                <Icon name="users" />
                Présences
              </Link>
            </div>
            <nav className="tabs sixTabs studioScroll" aria-label="Congés et absences">
              {(
                [
                  ["wait", "Demandes · " + waiting.length],
                  ["justifications", "Justificatifs · " + initialStats.justificationAttention],
                  ["list", "Registre"],
                ] as [Tab, string][]
              ).map(([id, label]) => (
                <button key={id} onClick={() => setTab(id)} aria-pressed={id === "wait" ? inbox : tab === id}>
                  {label}
                </button>
              ))}
              <Link className="studioTab" href="/dashboard/cabinet?vue=soldes">Soldes de congés</Link>
              <Link className="studioTab" href="/dashboard/manager">Délégations</Link>
              <Link className="studioTab" href="/dashboard/regles">
                <Icon name="sliders" />
                Règles de congés
              </Link>
            </nav>
            {inbox ? (
              <div className="inbox">
                <div className="letters">
                  <div className="inboxViews" role="group" aria-label="État des demandes">
                    {(
                      [
                        ["wait", "En attente"],
                        ["yes", "Acceptées"],
                        ["all", "Toutes"],
                      ] as [Tab, string][]
                    ).map(([id, label]) => (
                      <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="requestChoices" ref={requests} key={tab}>
                    {letters.map((a) => (
                      <button
                        key={a.id}
                        className="letter"
                        onClick={() => openRequest(a.id)}
                        aria-pressed={selected?.id === a.id}
                      >
                        <span className="vPerson">
                          <Face id={a.employeeId} size={41} />
                          <span>
                            <b>{a.employeeName}</b>
                            <small>
                              {TYPE_META[a.type]?.label || a.type} · {durationInDays(a)} j
                            </small>
                          </span>
                        </span>
                        <span>
                          <b>{period(a)}</b>
                          {badge(a)}
                        </span>
                        <Icon name="right" />
                      </button>
                    ))}
                    {!letters.length ? <p className="quiet">Aucune demande dans cette vue.</p> : null}
                  </div>
                  {preview ? (
                    <TeamPeek employees={employees} coverage={coverage} selected={selected} peak={preview} />
                  ) : (
                    <div className="studioFoot">
                      Absences validées · {initialStats.today} aujourd’hui, {initialStats.validatedThisMonth} ce mois-ci
                    </div>
                  )}
                  <Link className="textAction" href="/dashboard/portail">
                    <Icon name="phone" />
                    Accès salariés <Icon name="arrow" />
                  </Link>
                </div>
                {selected ? (
                  <div
                    className="letterContent pine"
                    key={selected.id}
                    ref={requestPanel}
                    tabIndex={-1}
                    role="region"
                    aria-label={"Demande de " + selected.employeeName}
                    style={{ "--request-ink": leaveColor.color, "--request-wash": leaveColor.wash } as CSSProperties}
                  >
                    <div className="row between">
                      <Link className="row" href={"/dashboard/employees/" + selected.employeeId}>
                        <Face id={selected.employeeId} size={52} />
                        <span>
                          <b>{selected.employeeName}</b>
                          <small>{selected.employeePosition}</small>
                        </span>
                      </Link>
                      {badge(selected)}
                    </div>
                    <div className="requestPeriod">
                      <h3>{period(selected)}</h3>
                      <p>
                        {TYPE_META[selected.type]?.label || selected.type} · {durationInDays(selected)} j calendaires
                      </p>
                    </div>
                    <WeekOff from={selected.startDate.slice(0, 10)} to={selected.endDate.slice(0, 10)} />
                    {selected.type === "PAID_LEAVE" && selected.status === "TO_VALIDATE" && isAdmin ? (
                      <LeaveEstimate key={selected.id} request={selected.id} employee={selected.employeeId}/>
                    ) : null}
                    {selected.notes ? <p className="quoted">{selected.notes}</p> : null}
                    {selected.ruleVerdict || selected.ruleDecision ? <HouseRulePanel absence={selected} /> : null}
                    {preview && selected.status === "TO_VALIDATE" ? (
                      <p className="decisionText">
                        Le {dateText(preview.day)}, {preview.absent} salarié{preview.absent === 1 ? "" : "s"} sur{" "}
                        {preview.total} {preview.absent === 1 ? "serait absent" : "seraient absents"} si vous acceptez.
                        Ce calcul exclut les autres demandes en attente.
                      </p>
                    ) : null}
                    {selected.reviewer ? <p className="decisionText">Décision de {selected.reviewer}</p> : null}
                    {selected.rejectedReason ? <p className="decisionText">{selected.rejectedReason}</p> : null}
                    <div className="row wrapBtns">
                      {isAdmin && selected.payrollImpactStatus !== "INTEGRATED" && selected.status === "TO_VALIDATE" ? (
                        <button
                          className="button"
                          disabled={isPending}
                          onClick={() => runAction(() => validateAbsence(selected.id, selected.version))}
                        >
                          <Icon name="check" />
                          Valider la demande
                        </button>
                      ) : null}
                      {isAdmin &&
                      selected.payrollImpactStatus !== "INTEGRATED" &&
                      !["VALIDATED", "REJECTED"].includes(selected.status) ? (
                        <button className="textAction" disabled={isPending} onClick={() => reject(selected)}>
                          Refuser
                        </button>
                      ) : null}
                      <button className="textAction" onClick={() => setEditor({ mode: "edit", absence: selected })}>
                        {selected.status === "TO_REVIEW_JUSTIFICATION" ? "Vérifier le justificatif" : "Détail"}
                      </button>
                    </div>
                    <div className="linksBelow">
                      {letters.length > 1 ? (
                        <button
                          className="textAction requestBack"
                          onClick={() => {
                            const origin =
                              requests.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
                            origin?.focus({ preventScroll: true });
                            origin?.scrollIntoView({ block: "center" });
                          }}
                        >
                          <Icon name="left" />
                          Demandes
                        </button>
                      ) : null}
                      <Link
                        className="textAction"
                        href={"/dashboard/calendar/presences?date=" + selected.startDate.slice(0, 10)}
                      >
                        <Icon name="calendar" />
                        Présences
                      </Link>
                      <Link
                        className="textAction"
                        href={"/dashboard/employees/" + selected.employeeId + "?onglet=espace"}
                      >
                        <Icon name="phone" />
                        Espace salarié
                      </Link>
                    </div>
                  </div>
                ) : (
                  <aside className="resting">
                    <Art asset="assis-jambe-tendue" />
                    <h3>{tab === "wait" ? "Tout est à jour." : "Aucune demande."}</h3>
                    {tab !== "all" ? (
                      <button className="underline" onClick={() => setTab("all")}>
                        Consulter l’historique
                      </button>
                    ) : null}
                  </aside>
                )}
              </div>
            ) : (
              <section className="studioNative">
                <div className="border-b border-surface-border px-4 py-3 lg:px-5">
                  <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                      <label className="relative min-w-0 flex-1 sm:max-w-xs">
                        <Search
                          size={16}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
                        />
                        <input
                          value={search}
                          aria-label="Rechercher un salarié"
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Rechercher un salarié..."
                          className="h-10 w-full rounded-lg border border-surface-border bg-white pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-primary"
                        />
                      </label>
                      <select
                        aria-label="Motif de l’absence"
                        value={typeFilter}
                        onChange={(event) => setTypeFilter(event.target.value)}
                        className="h-10 min-w-[180px] rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary"
                      >
                        <option value="ALL">Tous les motifs</option>
                        {Object.entries(TYPE_META).map(([value, meta]) => (
                          <option key={value} value={value}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Statut du dossier"
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        className="h-10 min-w-[180px] rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary"
                      >
                        <option value="ACTIVE">Hors refusées</option>
                        <option value="ALL">Tous les statuts</option>
                        <option value="TO_VALIDATE">À valider</option>
                        <option value="TO_PROVIDE_JUSTIFICATION">Justificatif à fournir</option>
                        <option value="TO_REVIEW_JUSTIFICATION">Justificatif à vérifier</option>
                        <option value="VALIDATED">Validées</option>
                        <option value="REJECTED">Refusées</option>
                      </select>
                    </div>
                  </div>
                </div>
                {tab === "list" && (
                  <AbsenceTable
                    absences={filteredAbsences}
                    isAdmin={isAdmin}
                    isPending={isPending}
                    onOpen={(absence) => setEditor({ mode: "edit", absence })}
                    onDelete={(absence) => confirmDelete(absence)}
                    onValidate={(absence) => runAction(() => validateAbsence(absence.id, absence.version))}
                    onReject={reject}
                  />
                )}

                {tab === "justifications" && (
                  <JustificationsView
                    absences={filteredAbsences.filter((absence) => absence.justificationRequired)}
                    isAdmin={isAdmin}
                    isPending={isPending}
                    runAction={runAction}
                    askReason={askJustificationRejection}
                    onOpen={(absence) => setEditor({ mode: "edit", absence })}
                  />
                )}
              </section>
            )}
          </div>
        )}

        {editor && (editor.mode === "create" || currentAbsence) && (
          <AbsenceDrawer
            notice={notice}
            coverage={coverage}
            mode={editor.mode}
            preset={editor.preset}
            absence={currentAbsence}
            employees={employees}
            isAdmin={isAdmin}
            isPending={isPending}
            onClose={() => setEditor(null)}
            onSubmit={(formData) => {
              const action =
                editor.mode === "create"
                  ? () => createAbsence(undefined, formData)
                  : () => updateAbsence(editor.absence!.id, formData);
              runAction(action, editor.mode === "create" ? "Absence enregistrée." : "Absence modifiée.", () =>
                setEditor(null),
              );
            }}
            onDelete={(absence) => confirmDelete(absence, () => setEditor(null))}
            onValidate={(absence) => runAction(() => validateAbsence(absence.id, absence.version))}
            onReject={reject}
            runAction={runAction}
            askReason={askJustificationRejection}
            closeOnEscape={!dialogOpen}
          />
        )}
      </div>
    </>
  );
}

function TeamPeek({
  employees,
  coverage,
  selected,
  peak,
}: {
  employees: Employee[];
  coverage: LeaveSpan[];
  selected: AbsenceWorkspaceItem;
  peak: { day: string; absent: number; total: number };
}) {
  const away = new Set(
    coverage.filter((q) => q.approved && q.start <= peak.day && q.end >= peak.day).map((q) => q.employeeId),
  );
  away.add(selected.employeeId);
  const present = employees.filter((p) => employed(p, peak.day) && !away.has(p.id));
  return (
    <section className="teamPeek">
      <div className="row between">
        <h3>{selected.status === "VALIDATED" ? "Présences prévues" : "Si vous validez"}</h3>
        <Link className="textAction" href={"/dashboard/calendar/presences?date=" + peak.day}>
          Détail <Icon name="arrow" />
        </Link>
      </div>
      <div className="peekLine">
        <svg className="dossierLine" viewBox="0 0 400 48" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0 29 C56 14 112 45 183 27 S294 11 288 26 C278 51 236 26 286 22 Q339 25 400 12"
            fill="none"
            stroke="#19765f"
            strokeWidth="2"
          />
        </svg>
        <span>
          {present.slice(0, 5).map((p) => (
            <Face key={p.id} id={p.id} size={42} />
          ))}
          {present.length > 5 ? <b>+{present.length - 5}</b> : null}
        </span>
        <b>
          {present.length} <small>sur {peak.total}</small>
        </b>
      </div>
      <p>Effectif prévu le {dateText(peak.day)}.</p>
    </section>
  );
}
function AbsenceTable({
  absences,
  isAdmin,
  isPending,
  onOpen,
  onDelete,
  onValidate,
  onReject,
}: {
  absences: AbsenceWorkspaceItem[];
  isAdmin: boolean;
  isPending: boolean;
  onOpen: (absence: AbsenceWorkspaceItem) => void;
  onDelete: (absence: AbsenceWorkspaceItem) => void;
  onValidate: (absence: AbsenceWorkspaceItem) => void;
  onReject: (absence: AbsenceWorkspaceItem) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[1080px] w-full text-left">
        <thead className="border-b border-surface-border bg-surface-subtle text-[11px] uppercase tracking-wide text-ink-faint">
          <tr>
            <th className="px-5 py-3 font-semibold">Salarié</th>
            <th className="px-4 py-3 font-semibold">Motif</th>
            <th className="px-4 py-3 font-semibold">Période</th>
            <th className="px-4 py-3 font-semibold">Durée</th>
            <th className="px-4 py-3 font-semibold">Statut</th>
            <th className="px-4 py-3 font-semibold">Justificatif</th>
            <th className="px-4 py-3 font-semibold">Paie</th>
            <th className="px-5 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border">
          {absences.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-5 py-14 text-center text-sm text-ink-faint">
                Aucune absence ne correspond aux filtres.
              </td>
            </tr>
          ) : (
            absences.map((absence) => (
              <tr key={absence.id} className="hover:bg-surface-subtle/60">
                <td className="px-5 py-4">
                  <p className="text-sm font-medium text-ink">{absence.employeeName}</p>
                  <p className="mt-0.5 text-xs text-ink-faint">{absence.employeePosition || "Non renseigné"}</p>
                </td>
                <td className="px-4 py-4">
                  <TypeLabel type={absence.type} />
                </td>
                <td className="px-4 py-4 text-sm text-ink-soft">
                  {formatDate(absence.startDate)} → {formatDate(absence.endDate)}
                </td>
                <td className="px-4 py-4 text-sm text-ink-soft">{durationInDays(absence)} j</td>
                <td className="px-4 py-4">
                  <StatusPill value={absence.status} />
                  {absence.ruleVerdict && <RuleVerdictLine verdict={absence.ruleVerdict} />}
                </td>
                <td className="px-4 py-4">
                  <JustificationPill absence={absence} />
                </td>
                <td className="px-4 py-4">
                  <PayrollPill value={absence.payrollImpactStatus} />
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center justify-end gap-1">
                    <IconButton label="Ouvrir" onClick={() => onOpen(absence)}>
                      <Pencil size={16} />
                    </IconButton>
                    {isAdmin && absence.status === "TO_VALIDATE" && absence.payrollImpactStatus !== "INTEGRATED" && (
                      <IconButton
                        label="Valider"
                        onClick={() => onValidate(absence)}
                        disabled={isPending}
                        tone="text-accent-teal hover:bg-accent-teal/10"
                      >
                        <Check size={16} />
                      </IconButton>
                    )}
                    {isAdmin &&
                      !["VALIDATED", "REJECTED"].includes(absence.status) &&
                      absence.payrollImpactStatus !== "INTEGRATED" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onReject(absence)}
                          className="rounded-lg px-2 py-2 text-xs font-medium text-accent-rose hover:bg-accent-rose/5 disabled:opacity-50"
                        >
                          Refuser
                        </button>
                      )}
                    {isAdmin && absence.payrollImpactStatus !== "INTEGRATED" && (
                      <IconButton
                        label="Supprimer"
                        onClick={() => onDelete(absence)}
                        disabled={isPending}
                        tone="text-accent-rose hover:bg-accent-rose/5"
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    )}
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function JustificationsView({
  absences,
  isAdmin,
  isPending,
  runAction,
  askReason,
  onOpen,
}: {
  askReason: (options: AskOptions) => Promise<string | null>;
  absences: AbsenceWorkspaceItem[];
  isAdmin: boolean;
  isPending: boolean;
  runAction: (action: () => Promise<ActionResult>, fallback?: string, afterSuccess?: () => void) => void;
  onOpen: (absence: AbsenceWorkspaceItem) => void;
}) {
  const ordered = [...absences].sort(
    (a, b) => justificationRank(a) - justificationRank(b) || b.startDate.localeCompare(a.startDate),
  );

  function upload(event: FormEvent<HTMLFormElement>, absence: AbsenceWorkspaceItem) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    runAction(() => uploadAbsenceJustification(formData), `Justificatif ajouté pour ${absence.employeeName}.`);
  }

  return (
    <div className="p-4 lg:p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-ink">Suivi des justificatifs</h2>
        <p className="mt-1 text-xs text-ink-faint">
          Les documents manquants et ceux à vérifier sont affichés en priorité.
        </p>
      </div>
      {ordered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-border px-5 py-14 text-center text-sm text-ink-faint">
          Aucun justificatif à suivre avec les filtres actuels.
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {ordered.map((absence) => {
            const justification = absence.justification;
            const status = justification?.status ?? "TO_PROVIDE";
            return (
              <article key={absence.id} className="rounded-xl border border-surface-border bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{absence.employeeName}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {TYPE_META[absence.type]?.label ?? "Autre"} · {formatDate(absence.startDate)} →{" "}
                      {formatDate(absence.endDate)}
                    </p>
                  </div>
                  <JustificationPill absence={absence} />
                </div>

                {justification?.hasFile && (
                  <div className="mt-3 rounded-lg bg-surface-subtle px-3 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink">
                          {justification.fileName || "Justificatif"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-faint">
                          {justification.mimeType || "Document"}
                          {justification.sizeBytes ? ` · ${formatSize(justification.sizeBytes)}` : ""}
                        </p>
                      </div>
                      <a
                        href={`/api/absences/justifications/${justification.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 text-xs font-semibold text-brand-primary hover:underline"
                      >
                        Ouvrir
                      </a>
                    </div>
                    {justification.rejectionReason && (
                      <p className="mt-2 text-xs text-accent-rose">Motif : {justification.rejectionReason}</p>
                    )}
                  </div>
                )}

                {isAdmin &&
                  ["TO_PROVIDE", "REJECTED"].includes(status) &&
                  absence.payrollImpactStatus !== "INTEGRATED" && (
                    <form
                      onSubmit={(event) => upload(event, absence)}
                      className="mt-3 rounded-lg border border-dashed border-surface-border p-3"
                    >
                      <input type="hidden" name="absenceId" value={absence.id} />
                      <input
                        name="file"
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        required
                        className="block w-full text-xs text-ink-soft"
                      />
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-ink-faint">PDF, JPG, PNG · 4 Mo max</span>
                        <Button
                          type="submit"
                          variant="secondary"
                          disabled={isPending}
                          className="min-h-8 px-3 py-1.5 text-xs"
                        >
                          Déposer
                        </Button>
                      </div>
                    </form>
                  )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {isAdmin &&
                    status === "RECEIVED" &&
                    justification &&
                    absence.payrollImpactStatus !== "INTEGRATED" && (
                      <>
                        <Button
                          type="button"
                          disabled={isPending}
                          onClick={() => runAction(() => validateAbsenceJustification(justification.id))}
                          className="min-h-9 px-3 py-2 text-xs"
                        >
                          Vérifier
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={isPending}
                          onClick={() => {
                            void askReason(JUSTIFICATION_REJECTION).then((reason) => {
                              if (reason) runAction(() => rejectAbsenceJustification(justification.id, reason));
                            });
                          }}
                          className="min-h-9 px-3 py-2 text-xs"
                        >
                          Refuser
                        </Button>
                      </>
                    )}
                  <button
                    type="button"
                    onClick={() => onOpen(absence)}
                    className="ml-auto text-xs font-medium text-brand-primary hover:underline"
                  >
                    Ouvrir le dossier →
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

const JUSTIFICATION_REJECTION: AskOptions = {
  title: "Refuser ce justificatif ?",
  description: "Le salarié est prévenu et pourra en déposer un autre.",
  confirmLabel: "Refuser",
  danger: true,
  input: { label: "Motif du refus", required: true },
};

function justificationRank(absence: AbsenceWorkspaceItem) {
  const status = absence.justification?.status ?? "TO_PROVIDE";
  if (status === "RECEIVED") return 0;
  if (status === "TO_PROVIDE") return 1;
  if (status === "REJECTED") return 2;
  return 3;
}

function AbsenceDrawer({
  notice,
  coverage,
  preset,
  mode,
  absence,
  employees,
  isAdmin,
  isPending,
  onClose,
  onSubmit,
  onDelete,
  onValidate,
  onReject,
  runAction,
  askReason,
  closeOnEscape,
}: {
  notice: { tone: "success" | "error"; text: string } | null;
  coverage: LeaveSpan[];
  preset?: DayRange;
  askReason: (options: AskOptions) => Promise<string | null>;
  closeOnEscape: boolean;
  mode: "create" | "edit";
  absence: AbsenceWorkspaceItem | null;
  employees: Employee[];
  isAdmin: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => void;
  onDelete: (absence: AbsenceWorkspaceItem) => void;
  onValidate: (absence: AbsenceWorkspaceItem) => void;
  onReject: (absence: AbsenceWorkspaceItem) => void;
  runAction: (action: () => Promise<ActionResult>, fallback?: string, afterSuccess?: () => void) => void;
}) {
  const peak = useMemo(
    () =>
      absence && absence.status === "TO_VALIDATE"
        ? busiestDay(employees, coverage, {
            employeeId: absence.employeeId,
            start: absence.startDate.slice(0, 10),
            end: absence.endDate.slice(0, 10),
            approved: false,
          })
        : null,
    [employees, absence, coverage],
  );
  const integrated = absence?.payrollImpactStatus === "INTEGRATED";
  const [selectedType, setSelectedType] = useState(absence?.type ?? "");
  useEffect(() => {
    setSelectedType(absence?.type ?? "");
  }, [absence?.id, absence?.type, mode]);
  const isWorkStoppage = ["SICK_LEAVE", "WORK_ACCIDENT", "MATERNITY", "PATERNITY"].includes(selectedType);

  // Échap ferme le panneau (sauf si une fenêtre de confirmation est ouverte par-dessus).
  useEffect(() => {
    if (!closeOnEscape) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeOnEscape, onClose]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin || integrated) return;
    onSubmit(new FormData(event.currentTarget));
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAction(() => uploadAbsenceJustification(new FormData(event.currentTarget)));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/25 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "create" ? "Ajouter une absence" : "Dossier absence"}
    >
      <button type="button" onClick={onClose} aria-label="Fermer" className="absolute inset-0 cursor-default" />
      <aside className="relative z-10 flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-2xl sm:h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border sm:border-surface-border">
        <div className="flex items-start justify-between gap-4 border-b border-surface-border px-5 py-4">
          <div>
            <h2 className="leaveDrawerTitle">{mode === "create" ? "Ajouter une absence" : absence?.employeeName}</h2>
            {absence && (
              <p className="mt-1 text-xs text-ink-faint">
                {STATUS_META[absence.status]?.label ?? absence.status} ·{" "}
                {PAYROLL_META[absence.payrollImpactStatus]?.label ?? absence.payrollImpactStatus}
              </p>
            )}
          </div>
          <IconButton label="Fermer" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto">
          {peak && (
            <div className="mx-5 border-b border-surface-border py-5">
              <h3 className="text-base font-semibold">Si vous validez cette demande</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Le {formatDate(peak.day)}, {peak.absent} salarié{peak.absent === 1 ? "" : "s"} sur {peak.total}{" "}
                {peak.absent === 1 ? "aurait" : "auraient"} une absence validée.
              </p>
              <p className="mt-1 text-xs text-ink-faint">
                C’est le maximum sur la période, hors autres demandes en attente.
              </p>
            </div>
          )}
          {absence && (absence.ruleVerdict || absence.ruleDecision) && <HouseRulePanel absence={absence} />}
          <form id="absence-editor-form" onSubmit={submit} className="px-5 py-5">
            {integrated && (
              <div className="mb-4 rounded-xl border border-surface-border bg-surface-subtle px-4 py-3 text-xs leading-relaxed text-ink-soft">
                Les données utilisées dans la paie sont figées et le dossier est conservé. Pour un arrêt de travail, une
                nouvelle reprise réelle peut être enregistrée dans la section dédiée ci-dessous.
              </div>
            )}
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Salarié</span>
                <select
                  name="employeeId"
                  defaultValue={absence?.employeeId ?? preset?.employeeId ?? ""}
                  required
                  disabled={!isAdmin || integrated}
                  className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                >
                  <option value="">Sélectionner...</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.firstName} {employee.lastName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Type d'absence</span>
                <select
                  name="type"
                  value={selectedType}
                  onChange={(event) => setSelectedType(event.target.value)}
                  required
                  disabled={!isAdmin || integrated}
                  className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                >
                  <option value="">Sélectionner...</option>
                  {Object.entries(TYPE_META).map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink">Du</span>
                  <input
                    name="startDate"
                    type="date"
                    defaultValue={absence?.startDate.slice(0, 10) ?? preset?.start ?? dateKey(currentUtcDay())}
                    required
                    disabled={!isAdmin || integrated}
                    className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-ink">Au</span>
                  <input
                    name="endDate"
                    type="date"
                    defaultValue={absence?.endDate.slice(0, 10) ?? preset?.end ?? dateKey(currentUtcDay())}
                    required
                    disabled={!isAdmin || integrated}
                    className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                  />
                </label>
              </div>
              {isWorkStoppage && (
                <div className="rounded-xl border border-surface-border bg-surface-subtle/40 p-3">
                  <p className="text-sm font-medium text-ink">Informations DSN de l'arrêt</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-faint">
                    Renseignez les données du justificatif ou du signalement réel. Le dernier jour travaillé n’est pas
                    déduit automatiquement.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label className="block col-span-2 sm:col-span-1">
                      <span className="mb-1.5 block text-xs font-medium text-ink">Dernier jour travaillé</span>
                      <input
                        name="lastWorkedDate"
                        type="date"
                        defaultValue={absence?.lastWorkedDate?.slice(0, 10) ?? ""}
                        required
                        disabled={!isAdmin || integrated}
                        className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                      />
                    </label>
                    {selectedType === "WORK_ACCIDENT" && (
                      <label className="block col-span-2 sm:col-span-1">
                        <span className="mb-1.5 block text-xs font-medium text-ink">Date de l'accident</span>
                        <input
                          name="workAccidentDate"
                          type="date"
                          defaultValue={absence?.workAccidentDate?.slice(0, 10) ?? ""}
                          required
                          disabled={!isAdmin || integrated}
                          className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                        />
                      </label>
                    )}
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-ink">Début de subrogation</span>
                      <input
                        name="subrogationStartDate"
                        type="date"
                        defaultValue={absence?.subrogationStartDate?.slice(0, 10) ?? ""}
                        disabled={!isAdmin || integrated}
                        className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-ink">Fin de subrogation</span>
                      <input
                        name="subrogationEndDate"
                        type="date"
                        defaultValue={absence?.subrogationEndDate?.slice(0, 10) ?? ""}
                        disabled={!isAdmin || integrated}
                        className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-ink">Date de reprise réelle</span>
                      <input
                        name="returnDate"
                        type="date"
                        defaultValue={absence?.returnDate?.slice(0, 10) ?? ""}
                        disabled={!isAdmin || integrated}
                        className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-ink">Motif de reprise</span>
                      <select
                        name="returnReasonCode"
                        defaultValue={absence?.returnReasonCode ?? ""}
                        disabled={!isAdmin || integrated}
                        className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                      >
                        <option value="">Non renseigné</option>
                        <option value="01">01 · Reprise normale</option>
                        <option value="02">02 · Temps partiel thérapeutique</option>
                        <option value="03">03 · Temps partiel raison personnelle</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}
              <label className="flex items-start gap-3 rounded-xl border border-surface-border bg-surface-subtle/40 p-3">
                <input
                  name="justificationRequired"
                  type="checkbox"
                  defaultChecked={absence?.justificationRequired ?? false}
                  disabled={!isAdmin || integrated}
                  className="mt-0.5 h-4 w-4 rounded border-surface-border"
                />
                <span>
                  <span className="block text-sm font-medium text-ink">Justificatif demandé</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-faint">
                    Le document devra être reçu puis vérifié avant validation du dossier.
                  </span>
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Note interne</span>
                <textarea
                  name="notes"
                  defaultValue={absence?.notes ?? ""}
                  rows={4}
                  maxLength={1000}
                  disabled={!isAdmin || integrated}
                  placeholder="Informations utiles pour le suivi RH..."
                  className="w-full resize-y rounded-lg border border-surface-border bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-primary disabled:bg-surface-subtle"
                />
              </label>
            </div>
          </form>

          {absence &&
            isAdmin &&
            isWorkStoppage &&
            absence.status === "VALIDATED" &&
            ["READY", "INTEGRATED"].includes(absence.payrollImpactStatus) &&
            !absence.returnDate && (
              <form
                className="border-t border-surface-border px-5 py-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const formData = new FormData(event.currentTarget);
                  runAction(() => recordAbsenceRecovery(absence.id, formData), "Reprise enregistrée.", onClose);
                }}
              >
                <h3 className="text-sm font-semibold text-ink">Enregistrer la reprise réelle</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                  À renseigner après le retour du salarié. Les mois clôturés sont conservés ; les périodes ouvertes
                  concernées devront être recalculées. Vous pourrez ensuite préparer le signalement de reprise anticipée
                  dans Paie → DSN.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-ink">Date de reprise réelle</span>
                    <input
                      name="returnDate"
                      type="date"
                      required
                      disabled={isPending}
                      className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-ink">Motif de reprise</span>
                    <select
                      name="returnReasonCode"
                      required
                      defaultValue=""
                      disabled={isPending}
                      className="h-11 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink outline-none focus:border-brand-primary"
                    >
                      <option value="" disabled>
                        Choisir le motif
                      </option>
                      <option value="01">01 · Reprise normale</option>
                      <option value="03">03 · Temps partiel raison personnelle</option>
                    </select>
                  </label>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button type="submit" disabled={isPending}>
                    {isPending && <Loader2 size={15} className="animate-spin" />}Enregistrer la reprise
                  </Button>
                </div>
              </form>
            )}

          {absence && (
            <div className="border-t border-surface-border px-5 py-5">
              <h3 className="text-sm font-semibold text-ink">Traitement du dossier</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusPill value={absence.status} />
                <JustificationPill absence={absence} />
                <PayrollPill value={absence.payrollImpactStatus} />
              </div>
              {absence.reviewer ? <p className="text-sm">Décision de {absence.reviewer}</p> : null}
              {absence.rejectedReason && (
                <p className="mt-3 rounded-lg bg-accent-rose/5 px-3 py-2 text-xs text-accent-rose">
                  Motif du refus : {absence.rejectedReason}
                </p>
              )}

              {absence.justificationRequired && absence.justification?.hasFile && (
                <div className="mt-4 rounded-lg bg-surface-subtle p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-ink">
                        {absence.justification.fileName || "Justificatif"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-faint">
                        {absence.justification.mimeType || "Document"}
                        {absence.justification.sizeBytes ? ` · ${formatSize(absence.justification.sizeBytes)}` : ""}
                      </p>
                    </div>
                    <a
                      href={`/api/absences/justifications/${absence.justification.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-xs font-semibold text-brand-primary hover:underline"
                    >
                      Ouvrir
                    </a>
                  </div>
                </div>
              )}

              {isAdmin &&
                absence.justificationRequired &&
                !integrated &&
                (!absence.justification || ["TO_PROVIDE", "REJECTED"].includes(absence.justification.status)) && (
                  <form onSubmit={upload} className="mt-4 rounded-lg border border-dashed border-surface-border p-3">
                    <input type="hidden" name="absenceId" value={absence.id} />
                    <input
                      name="file"
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      required
                      className="block w-full text-xs text-ink-soft"
                    />
                    <div className="mt-2 flex justify-end">
                      <Button
                        type="submit"
                        variant="secondary"
                        disabled={isPending}
                        className="min-h-8 px-3 py-1.5 text-xs"
                      >
                        Déposer le justificatif
                      </Button>
                    </div>
                  </form>
                )}

              {isAdmin && absence.justification?.status === "RECEIVED" && !integrated && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    className="min-h-9 px-3 py-2 text-xs"
                    disabled={isPending}
                    onClick={() => runAction(() => validateAbsenceJustification(absence.justification!.id))}
                  >
                    Vérifier le justificatif
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-9 px-3 py-2 text-xs"
                    disabled={isPending}
                    onClick={() => {
                      void askReason(JUSTIFICATION_REJECTION).then((reason) => {
                        if (reason) runAction(() => rejectAbsenceJustification(absence.justification!.id, reason));
                      });
                    }}
                  >
                    Refuser le justificatif
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-surface-border bg-white px-5 py-4">
          {notice && (
            <p
              role={notice.tone === "error" ? "alert" : "status"}
              className={"mb-3 text-sm " + (notice.tone === "error" ? "text-accent-rose" : "text-accent-teal")}
            >
              {notice.text}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {mode === "edit" && absence && isAdmin && !integrated && (
              <Button
                type="button"
                variant="danger"
                disabled={isPending}
                onClick={() => onDelete(absence)}
                className="mr-auto"
              >
                <Trash2 size={15} /> Supprimer
              </Button>
            )}
            {mode === "edit" && absence && isAdmin && absence.status === "TO_VALIDATE" && !integrated && (
              <Button type="button" variant="secondary" disabled={isPending} onClick={() => onValidate(absence)}>
                <Check size={15} /> Valider
              </Button>
            )}
            {mode === "edit" &&
              absence &&
              isAdmin &&
              !["VALIDATED", "REJECTED"].includes(absence.status) &&
              !integrated && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() => onReject(absence)}
                  className="text-accent-rose"
                >
                  Refuser
                </Button>
              )}
            <Button type="button" variant="secondary" onClick={onClose}>
              Fermer
            </Button>
            {isAdmin && !integrated && (
              <Button type="submit" form="absence-editor-form" disabled={isPending}>
                {isPending && <Loader2 size={15} className="animate-spin" />}
                {mode === "create" ? "Ajouter" : "Enregistrer"}
              </Button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

const VERDICT_META: Record<string, { short: string; title: string; tone: string; border: string }> = {
  APPROVE: {
    short: "Conforme aux règles",
    title: "Conforme aux règles de congés",
    tone: "text-accent-teal",
    border: "border-l-accent-teal",
  },
  REFUSE: {
    short: "Refus proposé",
    title: "Les règles de congés proposent de refuser",
    tone: "text-accent-rose",
    border: "border-l-accent-rose",
  },
  REVIEW: {
    short: "À arbitrer",
    title: "À arbitrer par vous",
    tone: "text-accent-amber",
    border: "border-l-accent-amber",
  },
};

function RuleVerdictLine({ verdict }: { verdict: NonNullable<AbsenceWorkspaceItem["ruleVerdict"]> }) {
  const meta = VERDICT_META[verdict.outcome];
  if (!meta) return null;
  return <p className={`mt-1 text-[11px] font-medium ${meta.tone}`}>{meta.short}</p>;
}

function HouseRulePanel({ absence }: { absence: AbsenceWorkspaceItem }) {
  const pending = !["VALIDATED", "REJECTED"].includes(absence.status);
  const verdict = pending ? absence.ruleVerdict : null;
  const decision = absence.ruleDecision;
  if (verdict) {
    const meta = VERDICT_META[verdict.outcome];
    if (!meta) return null;
    return (
      <div className="border-b border-surface-border px-5 py-4">
        <div className={`rounded-r-lg border border-l-[3px] border-surface-border px-4 py-3 ${meta.border}`}>
          <p className={`text-sm font-semibold ${meta.tone}`}>{meta.title}</p>
          <p className="mt-1.5 text-xs leading-5 text-ink-soft">{verdict.hrDetails}</p>
          {verdict.outcome === "REFUSE" && verdict.employeeExplanation && (
            <p className="mt-2 text-xs leading-5 text-ink-faint">
              Si vous refusez, le motif proposé au salarié est déjà rédigé, sans le nom de ses collègues.
            </p>
          )}
          <p className="mt-2 text-[11px] text-ink-faint">
            {verdict.rules.map((rule) => `${rule.title}, version ${rule.version}`).join(" ; ")}.{" "}
            <Link href="/dashboard/regles" className="underline underline-offset-4 hover:text-ink">
              Voir les règles
            </Link>
          </p>
        </div>
      </div>
    );
  }
  if (!decision) return null;
  const when = new Date(decision.createdAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const text =
    decision.decidedBy === "RULE"
      ? `Validée automatiquement le ${when}, selon les règles de congés.`
      : decision.followedRules
        ? `${decision.decision === "VALIDATED" ? "Validée" : "Refusée"} le ${when}, comme le proposaient les règles de congés.`
        : `${decision.decision === "VALIDATED" ? "Validée" : "Refusée"} le ${when}, à l’encontre de la proposition des règles de congés.`;
  return (
    <div className="border-b border-surface-border px-5 py-4">
      <h3 className="text-sm font-semibold text-ink">Règles de congés</h3>
      <p className="mt-1.5 text-xs leading-5 text-ink-soft">{text}</p>
      <p className="mt-1 text-xs leading-5 text-ink-faint">Au moment de la décision : {decision.hrExplanation}</p>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
  disabled = false,
  tone = "text-ink-soft hover:bg-surface-subtle hover:text-ink",
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  tone?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${tone}`}
    >
      {children}
    </button>
  );
}
