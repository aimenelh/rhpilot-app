import {StageTools} from "./StageTools";
import {JacketArt,Icon,colors,artIndex} from "@/components/atelier/Studio";
import { siteCalendar } from "@/lib/workSitesData";
import { locationOn,siteLabel } from "@/lib/workSites";
import {dateKey} from "@/lib/pilotPlanning";
import {FileRun,Launch} from "./FileRun";
import { canUsePayroll } from "@/lib/payrollAccess";
import { weeklyHoursFromMonthly } from "@/lib/contractWorkTime";
import { resolveWeeklySchedule } from "@/lib/payroll/bulletin/inputs";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateEmployee, archiveEmployee } from "../actions";
import { triggerEvent } from "../../events/actions";
import { EmployeeForm } from "../EmployeeForm";
import { ConfirmArchiveButton } from "../ConfirmArchiveButton";
import { TriggerEventForm } from "../../events/TriggerEventForm";
import { Card } from "@/components/ui/Card";
import { getUserDisplayName } from "@/lib/displayName";
import { formatDate, formatDuration } from "@/lib/format";
import { isOverdue, daysUntil } from "@/lib/urgency";
import {
  getProbationEndDate,
  isProbationActive,
  isProbationHistoricalAtEntry,
  shouldOfferProbationWorkflow,
} from "@/lib/probationTracking";
import { ArrowUpRight, CalendarClock, Hourglass, Stethoscope, Wallet, UserRound } from "lucide-react";
import { summarizeParcours } from "@/lib/parcoursSummary";
import { CcnHint } from "@/components/CcnHint";
import { PayrollProfileSection } from "../../payroll/PayrollProfileSection";
import { loadClassificationGrids } from "@/lib/payroll/collective-classifications";
import { EmployeeDocumentsTable, EmployeeSpaceCard, ExitDocumentButtons, UploadEmployeeDocumentForm } from "../EmployeeSpaceSection";
import { loadAdminDocuments, loadSpaceStatuses } from "@/lib/employee-space/admin-summary";
import { loadExitContext } from "@/lib/employee-space/exit-context";
import { electronicPayslipReadiness } from "@/lib/employee-space/notice-rules";
import { employeeArchiveParts } from "@/lib/employee-space/archive-server";
import { employeeAccessWhere, eventAccessWhere, isOrganizationAdmin, taskAccessWhere } from "@/lib/accessPolicy";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "apercu", label: "Parcours RH" },
  { key: "informations", label: "Informations" },
  { key: "historique", label: "Historique" },
  { key: "paie", label: "Paie" },
  { key: "espace", label: "Espace salarié" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const CONTRACT_LABELS: Record<string, string> = { CDI: "CDI", CDD: "CDD", APPRENTISSAGE: "Apprentissage", PROFESSIONNALISATION: "Contrat de professionnalisation" };

const SPACE_LABELS: Record<string, string> = { ACTIVE: "Activé", INVITED: "Invitation envoyée", EXPIRED: "Invitation expirée", REVOKED: "Accès retiré", NONE: "Pas encore invité" };

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { welcome?: string; onglet?: string; parcours?: string; etape?: string };
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");

  // Filtre explicite par organizationId : ne jamais se fier uniquement
  // à l'id reçu dans l'URL, même si le schéma protège déjà les
  // écritures croisées entre organisations (point 6 — voir aussi
  // actions.ts qui applique la même règle sur les mutations).
  const employee = await prisma.employee.findFirst({
    where: {
      id: params.id,
      organizationId: membership.organizationId,
      deletedAt: null,
      ...employeeAccessWhere(membership),
    },
  });

  if (!employee) notFound();

  const canManageEmployee = isOrganizationAdmin(membership);
  const siteToday=dateKey(new Date());
  const sites=await siteCalendar(membership.organizationId,[employee.id],siteToday);
  const workplace=siteLabel(sites.options,locationOn(sites.history[employee.id],siteToday));
  // L'onglet Paie suit l'accès anticipé au module Paie (lib/payrollAccess).
  const canSeePayroll = canUsePayroll(membership);
  const visibleTabs = TABS.filter((item) => item.key !== "paie" || canSeePayroll);

  // Profil paie montré dans l'onglet : celui d'aujourd'hui, ou celui de l'entrée pour un salarié pas encore arrivé.
  const profileReferenceDate = employee.hireDate > new Date() ? employee.hireDate : new Date();
  const [memberships, eventTemplates, employeeEvents, organization, payrollProfile, workProfile, collectiveAgreements] = await Promise.all([
    prisma.membership.findMany({
      where: {
        organizationId: membership.organizationId,
        deletedAt: null,
        ...(canManageEmployee
          ? {}
          : {
              id: {
                in: [
                  membership.id,
                  ...(employee.managerMembershipId ? [employee.managerMembershipId] : []),
                ],
              },
            }),
      },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    canManageEmployee
      ? prisma.eventTemplate.findMany({
          where: { archivedAt: null },
          orderBy: { label: "asc" },
        })
      : Promise.resolve([]),
    prisma.employeeEvent.findMany({
      where: { employeeId: employee.id, organizationId: membership.organizationId, deletedAt: null, ...eventAccessWhere(membership) },
      include: {
        eventTemplate: true,
        tasks: { where: taskAccessWhere(membership),orderBy:[{stepOrder:"asc"},{id:"asc"}],include:{assignedMembership:{select:{user:{select:{firstName:true,lastName:true,email:true}}}},attachments:{select:{id:true,fileName:true,sizeBytes:true,uploadedByMembershipId:true},orderBy:{createdAt:"desc"}}} },
      },
      orderBy: { triggerDate: "desc" },
    }),
    prisma.organization.findUnique({
      where: { id: membership.organizationId },
      select: { conventionCollective: true, collectiveAgreementId: true },
    }),
    canSeePayroll
      ? prisma.payrollProfile.findFirst({
          where: {
            organizationId: membership.organizationId,
            employeeId: employee.id,
            effectiveFrom: { lte: profileReferenceDate },
            OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: profileReferenceDate } }],
          },
          orderBy: { effectiveFrom: "desc" },
        })
      : Promise.resolve(null),
    canManageEmployee
      ? prisma.payrollProfile.findFirst({
          where: {
            organizationId: membership.organizationId,
            employeeId: employee.id,
          },
          orderBy: { effectiveFrom: "desc" },
        })
      : Promise.resolve(null),
    canManageEmployee
      ? prisma.collectiveAgreement.findMany({
          where: { status: "ACTIVE" },
          select: { id: true, idcc: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  type ProfileExtrasRow = { weeklySchedule: unknown; structuralOvertimeHours: unknown; structuralOvertimeRate: unknown; healthPlanWaiver: boolean | null };
  type LeaveOpeningRow = { asOf: Date; previousAcquired: unknown; previousTaken: unknown; currentAcquired: unknown; currentTaken: unknown; referenceGross: unknown; referenceAcquiredDays: unknown; currentReferenceGross: unknown };
  type PayrollOpeningRow = { year: number; throughMonth: number; cumuls: unknown; sickPayHistory: unknown };
  const toNullableNumber = (value: unknown) => (value === null || value === undefined ? null : Number(value));
  const [profileExtrasRows, leaveOpeningRows, payrollOpeningRows] = canSeePayroll && searchParams.onglet === "paie"
    ? await Promise.all([
        payrollProfile ? prisma.$queryRaw<ProfileExtrasRow[]>`SELECT "weeklySchedule", "structuralOvertimeHours", "structuralOvertimeRate", "healthPlanWaiver" FROM "payroll_profiles" WHERE "id" = ${payrollProfile.id}` : Promise.resolve([] as ProfileExtrasRow[]),
        prisma.$queryRaw<LeaveOpeningRow[]>`SELECT "asOf", "previousAcquired", "previousTaken", "currentAcquired", "currentTaken", "referenceGross", "referenceAcquiredDays", "currentReferenceGross" FROM "employee_paid_leave_openings" WHERE "organizationId" = ${membership.organizationId} AND "employeeId" = ${employee.id} ORDER BY "asOf" DESC LIMIT 1`,
        prisma.$queryRaw<PayrollOpeningRow[]>`SELECT "year", "throughMonth", "cumuls", "sickPayHistory" FROM "employee_payroll_openings" WHERE "organizationId" = ${membership.organizationId} AND "employeeId" = ${employee.id} ORDER BY "year" DESC LIMIT 1`,
      ]).catch(() => [[], [], []] as [ProfileExtrasRow[], LeaveOpeningRow[], PayrollOpeningRow[]])
    : [[], [], []] as [ProfileExtrasRow[], LeaveOpeningRow[], PayrollOpeningRow[]];
  // Grilles de classification des conventions intégrées : le profil propose une liste
  // au lieu d'un code à taper, pour que le contrôle des minima retrouve la bonne règle.
  const classificationGrids = canSeePayroll && searchParams.onglet === "paie"
    ? await loadClassificationGrids().catch(() => ({} as Awaited<ReturnType<typeof loadClassificationGrids>>))
    : {};
  const profileExtras = profileExtrasRows[0];
  const leaveOpening = leaveOpeningRows[0];
  const payrollOpeningRow = payrollOpeningRows[0];

  // Espace salarié : accès, documents publiés et documents de sortie.
  // Fiche en onglets : les données lourdes ne sont lues que pour l'onglet ouvert.
  const tab: TabKey = canManageEmployee && visibleTabs.some((item) => item.key === searchParams.onglet) ? (searchParams.onglet as TabKey) : "apercu";
  const onSpaceTab = tab === "espace";
  const [spaceStatuses, spaceDocuments, exitContext] = canManageEmployee
    ? await Promise.all([
        loadSpaceStatuses(membership.organizationId, [employee.id]),
        onSpaceTab ? loadAdminDocuments(membership.organizationId, [employee.id]) : Promise.resolve([] as Awaited<ReturnType<typeof loadAdminDocuments>>),
        onSpaceTab && employee.contractEndDate ? loadExitContext(membership.organizationId, employee.id).catch(() => null) : Promise.resolve(null),
      ])
    : [new Map(), [], null] as const;
  const spaceStatus = spaceStatuses.get(employee.id);
  const archiveParts = canManageEmployee && spaceDocuments.length > 0 ? await employeeArchiveParts(membership.organizationId, employee.id).catch(() => []) : [];
  const exitReady = exitContext && !("error" in exitContext) ? exitContext : null;
  const exitMonthLabel = employee.contractEndDate ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(employee.contractEndDate) : "";

  const potentialManagers = memberships.map((m) => ({
    id: m.id,
    label: `${getUserDisplayName(m.user)} (${m.user.email})`,
  }));

  const updateEmployeeWithId = updateEmployee.bind(null, employee.id);
  const archiveEmployeeWithId = archiveEmployee.bind(null, employee.id);
  const triggerEventForEmployee = triggerEvent.bind(null, employee.id);

  const medicalVisitOverdue =
    employee.nextMedicalVisitDate && isOverdue(employee.nextMedicalVisitDate, "TODO");

  const probationEndDate = getProbationEndDate(employee);
  const probationHistoricalAtEntry = isProbationHistoricalAtEntry(employee);
  const probationActive = isProbationActive(employee);
  const probationTrackable = shouldOfferProbationWorkflow(employee);
  const visibleEmployeeEvents = employeeEvents.filter(
    (event) =>
      !(
        event.eventTemplate.key === "fin_periode_essai" &&
        probationHistoricalAtEntry && event.id!==searchParams.parcours
      )
  );

  const manager = memberships.find((m: { id: string }) => m.id === employee.managerMembershipId);
  const workMonthlyHours = workProfile?.monthlyHours == null ? null : Number(workProfile.monthlyHours);
  const workSchedule = workMonthlyHours && workMonthlyHours > 0
    ? resolveWeeklySchedule(workProfile?.weeklySchedule ?? null, workMonthlyHours).schedule
    : null;
  const workWeeklyHours = workMonthlyHours && workMonthlyHours > 0 ? weeklyHoursFromMonthly(workMonthlyHours) : null;
  const workTimeSummary = workWeeklyHours == null
    ? "À compléter"
    : workWeeklyHours > 35.01
      ? `${workWeeklyHours.toLocaleString("fr-FR")} h/semaine · ${(workWeeklyHours - 35).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h au-delà de 35 h`
      : `${workWeeklyHours.toLocaleString("fr-FR")} h/semaine`;
  const href = (key: TabKey) => `/dashboard/employees/${employee.id}${key === "apercu" ? "" : `?onglet=${key}`}`;
  const contractEnded = Boolean(employee.contractEndDate && employee.contractEndDate < new Date());
  const statusLabel = employee.contractEndDate ? (contractEnded ? `Sorti·e le ${formatDate(employee.contractEndDate)}` : `Sortie prévue le ${formatDate(employee.contractEndDate)}`) : "En poste";
  const overdueTasks = visibleEmployeeEvents.reduce((total, event) => total + summarizeParcours(event.tasks).overdueCount, 0);
  const spaceLabel = SPACE_LABELS[spaceStatus?.status ?? "NONE"] ?? "Pas encore invité";

  // Ce qui demande de l'attention, en quelques cartes courtes plutôt qu'en bandeaux empilés.
  const highlights: Array<{ key: string; icon: typeof Hourglass; label: string; value: string; tone: "alert" | "info" | "muted"; link?: string }> = [];
  if (probationEndDate && !probationHistoricalAtEntry) {
    highlights.push({ key: "essai", icon: Hourglass, label: "Période d'essai", value: probationActive ? `Fin le ${formatDate(probationEndDate)}` : `Terminée le ${formatDate(probationEndDate)}`, tone: probationActive ? "info" : "muted" });
  }
  if (employee.nextMedicalVisitDate) {
    highlights.push({ key: "visite", icon: Stethoscope, label: "Visite médicale", value: medicalVisitOverdue ? `Dépassée de ${Math.abs(daysUntil(employee.nextMedicalVisitDate))} j` : formatDate(employee.nextMedicalVisitDate), tone: medicalVisitOverdue ? "alert" : "info" });
  }
  if (canManageEmployee) {
    if (canSeePayroll) highlights.push({ key: "paie", icon: Wallet, label: "Salaire brut mensuel", value: payrollProfile?.baseSalaryCents != null ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(payrollProfile.baseSalaryCents / 100) : "À renseigner", tone: payrollProfile?.baseSalaryCents != null ? "muted" : "alert", link: href("paie") });
    if (!employee.isDemoData) highlights.push({ key: "espace", icon: UserRound, label: "Espace salarié", value: spaceLabel, tone: spaceStatus?.status === "ACTIVE" ? "muted" : "info", link: href("espace") });
  }
  const toneClass = { alert: "border-accent-rose/30 bg-accent-rose/[0.04]", info: "border-brand-primary/20 bg-brand-primary/[0.03]", muted: "border-surface-border bg-white" };
  const iconClass = { alert: "text-accent-rose", info: "text-brand-primary", muted: "text-ink-faint" };

  const files=await prisma.employee.findMany({where:{organizationId:membership.organizationId,deletedAt:null,...employeeAccessWhere(membership)},select:{id:true},orderBy:[{lastName:"asc"},{firstName:"asc"},{id:"asc"}]});
  const index=files.findIndex(f=>f.id===employee.id);
  const logs=tab==="historique"&&canManageEmployee?await prisma.auditLog.findMany({where:{organizationId:membership.organizationId,entityId:{in:[employee.id,...visibleEmployeeEvents.flatMap(e=>[e.id,...e.tasks.map(t=>t.id)])]}},select:{id:true,action:true,createdAt:true,actor:{select:{firstName:true,lastName:true,email:true}}},orderBy:{createdAt:"desc"},take:100}):[];
  const historyLabels:Record<string,string>={"employee.updated":"Fiche mise à jour","employee.created":"Création de la fiche","task.status_updated":"Statut d’une étape modifié","task.assigned_manually":"Responsable modifié","task.added_manually":"Étape ajoutée","task.edited_manually":"Étape modifiée","task.deleted_manually":"Étape supprimée","employee_event.created":"Parcours lancé","employee_event.rescheduled":"Planning modifié"};
  const options=canManageEmployee?memberships.map(({id,user:{firstName,lastName,email}})=>({id,user:{firstName,lastName,email}})):[];
  const tools=tab==="apercu"?Object.fromEntries(visibleEmployeeEvents.flatMap(event=>event.tasks.map((task,index)=>[task.id,<StageTools key={task.id} task={task} admin={canManageEmployee} memberId={membership.id} members={options} position={index} total={event.tasks.length}/>]))):{};
  const tracks=visibleEmployeeEvents.map(e=>({id:e.id,title:e.eventTemplate.label,key:e.eventTemplate.key,start:dateKey(e.triggerDate),person:employee.id,name:employee.firstName+" "+employee.lastName,stages:e.tasks.map(t=>({id:t.id,label:t.label,date:dateKey(t.dueDate),updated:t.updatedAt.toISOString(),status:t.status,deadlineType:t.deadlineType,proof:t.proofRequired,attached:t.attachments.length>0,owner:t.assignedMembershipId,assigned:t.assignedMembership?getUserDisplayName(t.assignedMembership.user):null}))}));
  return (<>
    <div id="tools"><div className="pageTop dossierTop row between">
    <div className="row"><Link className="fileBack" href="/dashboard/employees"><Icon name="left"/> Salariés</Link><span className="divider">/</span><span className="fileLabel">Fiche salarié</span></div>
    {files.length>1?<div className="row browseFiles"><Link className="tool" aria-label="Dossier précédent" href={"/dashboard/employees/"+files[(index+files.length-1)%files.length].id}><Icon name="left"/></Link><span>{index+1} / {files.length}</span><Link className="tool" aria-label="Dossier suivant" href={"/dashboard/employees/"+files[(index+1)%files.length].id}><Icon name="right"/></Link></div>:null}
    </div></div>
    <div id="board"><article className={"personFile "+colors[artIndex(employee.id)%colors.length]}>
    <div className="jacket"><JacketArt id={employee.id}/><div className="fileIdentity"><h2>{employee.firstName} {employee.lastName}</h2><p>{employee.position||"Poste non renseigné"}{sites.options.length?" · "+workplace:""}{employee.contractEndDate?" · "+statusLabel:""}</p></div>
    <div className="job"><b>{employee.contractType?(CONTRACT_LABELS[employee.contractType]||employee.contractType)+" · ":""}{membership.organization.name}</b><small>Entrée le {formatDate(employee.hireDate)}</small></div></div>
    <nav className="fileNav tabs" aria-label="Rubriques de la fiche">{visibleTabs.filter(item=>canManageEmployee||item.key==="apercu").map(item=><Link className="studioTab" key={item.key} aria-current={tab===item.key?"page":undefined} href={href(item.key)} scroll={false}>{item.label}</Link>)}</nav>
    <div className="fileContent">
    {tab==="historique"&&canManageEmployee?<section className="studioLog"><h3>Historique du dossier</h3>{logs.map(log=><div key={log.id}><Icon name="history"/><span>{historyLabels[log.action]||"Dossier mis à jour"}<small>{log.actor?getUserDisplayName(log.actor):""}</small></span><time>{log.createdAt.toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Paris"})}</time></div>)}{!logs.length?<p>Aucune modification enregistrée.</p>:null}</section>:null}
      {tab === "apercu" ? (
        <div>
          {searchParams.welcome === "1" && (
            <div className="rounded-2xl border border-brand-primary/25 bg-brand-primary/5 px-5 py-4">
              <p className="text-sm font-semibold text-ink">Fiche de {employee.firstName} créée</p>
              <p className="mt-1 text-sm text-ink-soft">Vous pouvez maintenant lancer son premier parcours RH.</p>
            </div>
          )}

          {tracks.length?<FileRun tools={tools} key={[employee.id,searchParams.parcours,searchParams.etape].join("-")} rows={tracks} today={dateKey(new Date())} taskId={searchParams.etape} initial={searchParams.parcours} admin={canManageEmployee} members={canManageEmployee?memberships.map(m=>({id:m.id,name:getUserDisplayName(m.user)})):[]}/>:<p className="quiet">Aucun parcours en cours.</p>}
            {canManageEmployee && (
              <Launch expanded={!tracks.length||searchParams.welcome==="1"}>
                <TriggerEventForm
                  action={triggerEventForEmployee}
                  eventTemplates={eventTemplates.map((t) => ({ key: t.key, label: t.label }))}
                  employee={{
                    hireDate: employee.hireDate.toISOString(),
                    probationDuration: employee.probationDuration,
                    probationDurationUnit: employee.probationDurationUnit,
                  }}
                  conventionCollective={organization?.conventionCollective}
                  probationTrackable={probationTrackable}
                />
              </Launch>
            )}
<details className="studioSetup"><summary>Repères du dossier {overdueTasks>0?" · "+overdueTasks+" en retard":""}</summary>
          {highlights.length > 0 ? (
            <div className="rhp-highlights grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {highlights.map((item) => {
                const Icon = item.icon;
                const content = (
                  <>
                    <Icon size={18} className={`mt-0.5 shrink-0 ${iconClass[item.tone]}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-ink-faint">{item.label}</span>
                      <span className="block text-sm font-semibold text-ink">{item.value}</span>
                    </span>
                    {item.link ? <ArrowUpRight size={15} className="mt-0.5 shrink-0 text-ink-faint" /> : null}
                  </>
                );
                return item.link ? (
                  <Link key={item.key} href={item.link} className={`flex items-start gap-3 rounded-xl border px-4 py-3 transition hover:border-ink-faint ${toneClass[item.tone]}`}>{content}</Link>
                ) : (
                  <div key={item.key} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${toneClass[item.tone]}`}>{content}</div>
                );
              })}
            </div>
          ) : null}



          <section>
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">En bref</h2>
              {canManageEmployee ? <Link href={href("informations")} className="text-sm font-medium text-brand-primary hover:underline">Modifier</Link> : null}
            </div>
            <dl className="mt-3 grid gap-x-8 gap-y-3 rounded-xl border border-surface-border bg-white px-5 py-4 sm:grid-cols-3">
              <div><dt className="text-xs text-ink-faint">Site de travail</dt><dd className="mt-0.5 text-sm text-ink">{workplace}{canManageEmployee?<Link className="ml-3 text-brand-primary underline" href={"/dashboard/configuration/sites?salarie="+employee.id}>Modifier</Link>:null}</dd></div>
              <div><dt className="text-xs text-ink-faint">Responsable direct</dt><dd className="mt-0.5 text-sm text-ink">{manager ? getUserDisplayName(manager.user) : "Non défini"}</dd></div>
              <div><dt className="text-xs text-ink-faint">Catégorie professionnelle</dt><dd className="mt-0.5 text-sm text-ink">{employee.professionalCategory ?? "Non renseigné"}</dd></div>
              <div><dt className="text-xs text-ink-faint">Date d&apos;entrée</dt><dd className="mt-0.5 text-sm text-ink">{formatDate(employee.hireDate)}</dd></div>
              <div><dt className="text-xs text-ink-faint">Temps de travail</dt><dd className="mt-0.5 text-sm text-ink">{workTimeSummary}</dd></div>
              {employee.probationDuration && employee.probationDurationUnit ? <div><dt className="text-xs text-ink-faint">Période d&apos;essai</dt><dd className="mt-0.5 text-sm text-ink">{formatDuration(employee.probationDuration, employee.probationDurationUnit)}</dd></div> : null}
              <div><dt className="text-xs text-ink-faint">Fin de contrat</dt><dd className="mt-0.5 text-sm text-ink">{employee.contractEndDate ? formatDate(employee.contractEndDate) : "Non renseigné"}</dd></div>
              <div><dt className="flex items-center gap-1 text-xs text-ink-faint"><CalendarClock size={12} />Prochaine visite médicale</dt><dd className="mt-0.5 text-sm text-ink">{employee.nextMedicalVisitDate ? formatDate(employee.nextMedicalVisitDate) : "Non renseigné"}</dd></div>
            </dl>
          </section>

          {organization?.conventionCollective && (
            <CcnHint conventionCollective={organization.conventionCollective} context="fiche_salarie" />
          )}
        </details></div>
      ) : null}

      {tab === "paie" && canSeePayroll ? (
        <div className="-mt-3">
          <PayrollProfileSection
            employeeId={employee.id}
            firstName={employee.firstName}
            canEdit={["OWNER", "ADMIN"].includes(membership.accessRole)}
            hireDate={employee.hireDate.toISOString().slice(0, 10)}
            defaultEffectiveFrom={profileReferenceDate.toISOString().slice(0, 10)}
            profile={
              payrollProfile
                ? {
                    baseSalaryCents: payrollProfile.baseSalaryCents,
                    monthlyHours: payrollProfile.monthlyHours?.toString() ?? null,
                    collectiveAgreementId: payrollProfile.collectiveAgreementId,
                    classificationCode: payrollProfile.classificationCode,
                    classificationLabel: payrollProfile.classificationLabel,
                    level: payrollProfile.level,
                    coefficient: payrollProfile.coefficient,
                    seniorityDate: payrollProfile.seniorityDate?.toISOString() ?? null,
                    effectiveFrom: payrollProfile.effectiveFrom.toISOString(),
                    weeklySchedule: Array.isArray(profileExtras?.weeklySchedule) ? (profileExtras.weeklySchedule as number[]) : null,
                    structuralOvertimeHours: profileExtras?.structuralOvertimeHours == null ? null : String(profileExtras.structuralOvertimeHours),
                    structuralOvertimeRate: profileExtras?.structuralOvertimeRate == null ? null : String(Math.round(Number(profileExtras.structuralOvertimeRate) * 10000) / 100),
                    healthPlanWaiver: profileExtras?.healthPlanWaiver === true,
                  }
                : null
            }
            agreements={collectiveAgreements}
            classificationGrids={classificationGrids}
            organizationAgreementId={organization?.collectiveAgreementId ?? null}
            paidLeaveOpening={leaveOpening ? {
              asOf: leaveOpening.asOf.toISOString().slice(0, 10),
              previousAcquired: Number(leaveOpening.previousAcquired),
              previousTaken: Number(leaveOpening.previousTaken),
              currentAcquired: Number(leaveOpening.currentAcquired),
              currentTaken: Number(leaveOpening.currentTaken),
              referenceGross: toNullableNumber(leaveOpening.referenceGross),
              referenceAcquiredDays: toNullableNumber(leaveOpening.referenceAcquiredDays),
              currentReferenceGross: toNullableNumber(leaveOpening.currentReferenceGross),
            } : null}
            payrollOpening={payrollOpeningRow ? { year: Number(payrollOpeningRow.year), throughMonth: Number(payrollOpeningRow.throughMonth), cumuls: (payrollOpeningRow.cumuls ?? {}) as Record<string, number>, sickPayHistory: (payrollOpeningRow.sickPayHistory ?? null) as Record<string, number> | null } : null}
          />
        </div>
      ) : null}

      {tab === "espace" && canManageEmployee ? (
        <section id="espace-salarie" className="mt-5 space-y-4">
          <EmployeeSpaceCard
            summary={{
              employeeId: employee.id,
              firstName: employee.firstName,
              isDemo: employee.isDemoData,
              personalEmail: spaceStatus?.personalEmail ?? null,
              paperSince: spaceStatus?.paperSince?.toISOString() ?? null,
              paperSource: spaceStatus?.paperSource ?? null,
              account: { status: spaceStatus?.status ?? "NONE", email: spaceStatus?.email ?? null, invitedAt: spaceStatus?.invitedAt?.toISOString() ?? null, activatedAt: spaceStatus?.activatedAt?.toISOString() ?? null },
              notice: {
                at: spaceStatus?.noticeAt ?? null,
                method: spaceStatus?.noticeMethod ?? null,
                readiness: electronicPayslipReadiness({ noticeAt: spaceStatus?.noticeAt ?? null, method: spaceStatus?.noticeMethod ?? null, alreadyReceivedElectronic: spaceStatus?.hasElectronicPayslip ?? false, today: new Date().toISOString().slice(0, 10) }),
              },
            }}
          />
          {employee.contractEndDate && !employee.isDemoData ? (
            <div className="rounded-2xl border border-surface-border bg-white p-5">
              <h3 className="font-semibold text-ink">Documents de fin de contrat</h3>
              <p className="mt-1 text-sm text-ink-soft">Contrat terminé le {formatDate(employee.contractEndDate)}. Les documents publiés restent accessibles au salarié après son départ.</p>
              <div className="mt-4">
                <ExitDocumentButtons
                  employeeId={employee.id}
                  finalSettlementReady={Boolean(exitReady?.finalBulletin)}
                  finalSettlementHint={exitReady?.finalBulletin ? "Inventaire des sommes versées, repris du bulletin de sortie clôturé. À signer en deux exemplaires." : `Disponible une fois la paie de ${exitMonthLabel} calculée et clôturée : l'inventaire reprend le bulletin de sortie.`}
                  healthCoverageDetected={exitReady?.healthCoverageDetected ?? false}
                  existingKinds={spaceDocuments.filter((document) => !document.replaced).map((document) => document.kind)}
                />
              </div>
            </div>
          ) : null}
          {!employee.isDemoData ? (
            <div className="overflow-hidden rounded-2xl border border-surface-border bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-5 py-3">
                <h3 className="font-semibold text-ink">Documents publiés</h3>
                {archiveParts.length > 0 ? (
                  <span className="flex flex-wrap gap-3 text-sm">
                    {archiveParts.map((part) => <a key={part.index} href={`/api/employee-documents/archive/${employee.id}?partie=${part.index}`} className="font-semibold text-brand-primary hover:underline">{archiveParts.length === 1 ? "Tout télécharger (ZIP)" : `ZIP ${part.label}`}</a>)}
                  </span>
                ) : null}
              </div>
              <EmployeeDocumentsTable documents={spaceDocuments.map((document) => ({ ...document, publishedAt: document.publishedAt.toISOString(), employeeOpenedAt: document.employeeOpenedAt?.toISOString() ?? null }))} />
              <div className="border-t border-surface-border p-5"><UploadEmployeeDocumentForm employeeId={employee.id} defaultKind={employee.contractEndDate ? "FRANCE_TRAVAIL" : "OTHER"} compact /></div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "informations" && canManageEmployee ? (
        <div className="mt-5 max-w-xl">
          <EmployeeForm
            action={updateEmployeeWithId}
            submitLabel="Enregistrer les modifications"
            potentialManagers={potentialManagers}
            defaultValues={{
              firstName: employee.firstName,
              lastName: employee.lastName,
              civility: employee.civility ?? "",
              professionalCategory: employee.professionalCategory ?? "",
              position: employee.position ?? "",
              hireDate: employee.hireDate.toISOString().slice(0, 10),
              contractType: employee.contractType ?? "",
              contractEndDate: employee.contractEndDate
                ? employee.contractEndDate.toISOString().slice(0, 10)
                : "",
              weeklyHours: workWeeklyHours == null ? "" : String(workWeeklyHours),
              weeklySchedule: workSchedule ? workSchedule.map((hours) => String(hours)) : ["", "", "", "", "", "", ""],
              workScheduleEffectiveFrom: workProfile?.effectiveFrom.toISOString().slice(0, 10) ?? employee.hireDate.toISOString().slice(0, 10),
              probationDuration: employee.probationDuration?.toString() ?? "",
              probationDurationUnit: employee.probationDurationUnit ?? "",
              nextMedicalVisitDate: employee.nextMedicalVisitDate
                ? employee.nextMedicalVisitDate.toISOString().slice(0, 10)
                : "",
              managerMembershipId: employee.managerMembershipId ?? "",
              dependentChildren: employee.dependentChildren == null ? "" : String(employee.dependentChildren),
            }}
          />

          <Card id="archiver" className="mt-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-ink">Archiver ce salarié</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Le salarié disparaît des listes actives mais reste conservé pour
                  l&apos;historique, rien n&apos;est supprimé définitivement.
                </p>
              </div>
              <ConfirmArchiveButton
                action={archiveEmployeeWithId}
                employeeName={`${employee.firstName} ${employee.lastName}`}
              />
            </div>
          </Card>
        </div>
      ) : null}
    </div></article></div></>
  );
}
