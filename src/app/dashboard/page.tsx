import Link from "next/link";
import { Icon } from "@/components/atelier/Studio";
import { canUsePayroll } from "@/lib/payrollAccess";
import "./firstSteps.css";
import { getCurrentMemberships } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserDisplayName } from "@/lib/displayName";
import { isProbationHistoricalAtEntry } from "@/lib/probationTracking";
import { ACTIVE_TASK_SCOPE } from "@/lib/activeTaskScope";
import {
  canUpdateTask,
  employeeAccessWhere,
  eventAccessWhere,
  isOrganizationAdmin,
  taskAccessWhere,
} from "@/lib/accessPolicy";
import { CreateOrganizationForm } from "./CreateOrganizationForm";
import { generateDemoOrganization } from "./employees/demoActions";
import { DemoOrgSubmitButton } from "./employees/DemoOrgSubmitButton";
import { DashboardWorkspace } from "./DashboardWorkspace";
import { type DashboardTask } from "./dashboardModel";
import { dateKey, addDays } from "@/lib/pilotPlanning";
import "./events/planning.css";

export const metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

const AUDIT_LABELS: Record<string, (metadata: unknown) => string> = {
  "employee_event.rescheduled": () => "Planning du parcours mis à jour",
  "organization.created": () => "Organisation créée",
  "organization.demo_generated": () => "Entreprise de démonstration générée",
  "employee.created": () => "Nouveau salarié ajouté",
  "employee.updated": () => "Fiche salarié modifiée",
  "employee.archived": () => "Salarié archivé",
  "employee.reactivated": () => "Salarié réactivé",
  "employees.imported": (m) => `Import CSV (${(m as { count?: number })?.count ?? "?"} salariés)`,
  "employees.bulk_archived": (m) => `Archivage groupé (${(m as { count?: number })?.count ?? "?"} salariés)`,
  "employee_event.created": () => "Parcours RH déclenché",
  "employeeEvent.archived": () => "Parcours archivé",
  "cabinet.balances": () => "A repris les soldes de congés",
  "cabinet.prepared": () => "A préparé une version des variables",
  "cabinet.download": () => "A demandé le téléchargement du fichier du cabinet",
  "cabinet.sent": () => "A confirmé la remise au cabinet",
  "cabinet.checked": () => "A contrôlé l’import du cabinet",
  "cabinet.saved": () => "A enregistré une variable du mois",
  "cabinet.removed": () => "A retiré une variable du mois",
  "cabinet.linked": () => "A mis à jour une fiche pour le cabinet",
  "task.status_updated": () => "Statut d'une tâche mis à jour",
  "task.added_manually": () => "Étape ajoutée manuellement à un parcours",
  "task.edited_manually": () => "Étape d'un parcours modifiée",
  "task.deleted_manually": () => "Étape supprimée d'un parcours",
  "task.assigned_manually": () => "Tâche assignée manuellement",
  "invitation.created": () => "Invitation envoyée",
  "invitation.accepted": () => "Invitation acceptée",
  "invitation.accepted_via_code": () => "Invitation acceptée (via lien)",
  "membership.left_for_another_org": () => "A quitté cette organisation",
};

export default async function DashboardPage({ searchParams }: { searchParams: { filter?: string; view?: string; demarrage?: string } }) {
  const { user, memberships } = await getCurrentMemberships();
  if (!user) return null; // Le layout affiche l'initialisation de la session.
  if (memberships.length === 0) return <CreateOrganizationForm />;
  const membership = memberships[0];
  const organizationId = membership.organizationId;
  const admin = isOrganizationAdmin(membership);
  const today = new Date();
  const day = dateKey(today),
    limit = addDays(day, 7);
  const [employeeCount, eventCount, scopedTasks, pendingRequests, recentActivity, members, journeys] =
    await Promise.all([
      prisma.employee.count({ where: { organizationId, deletedAt: null, ...employeeAccessWhere(membership) } }),
      prisma.employeeEvent.count({
        where: { organizationId, deletedAt: null, employee: { deletedAt: null }, ...eventAccessWhere(membership) },
      }),
      prisma.task.findMany({
        where: { organizationId, status: { not: "CANCELLED" }, AND: [ACTIVE_TASK_SCOPE, taskAccessWhere(membership)] },
        select: {
          id: true,
          label: true,
          dueDate: true,
          updatedAt: true,
          status: true,
          deadlineType: true,
          _count: { select: { attachments: true } },
          assignedMembershipId: true,
          proofRequired: true,
          assignedMembership: { select: { user: { select: { firstName: true, lastName: true, email: true } } } },
          employeeEvent: {
            select: {
              id: true,
              triggerDate: true,
              eventTemplate: { select: { key: true, label: true } },
              employee: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  managerMembershipId: true,
                  hireDate: true,
                  createdAt: true,
                  probationDuration: true,
                  probationDurationUnit: true,
                },
              },
            },
          },
        },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
      admin
        ? prisma.absence.findMany({
            where: {
              organizationId,
              status: { in: ["TO_VALIDATE", "TO_REVIEW_JUSTIFICATION"] },
              employee: { deletedAt: null },
            },
            select: {
              id: true,
              startDate: true,
              endDate: true,
              status: true,
              employee: { select: { id: true, firstName: true, lastName: true } },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          })
        : Promise.resolve([]),
      admin
        ? prisma.auditLog.findMany({
            where: { organizationId },
            select: {
              id: true,
              action: true,
              metadata: true,
              createdAt: true,
              actor: { select: { firstName: true, lastName: true, email: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 8,
          })
        : Promise.resolve([]),
      admin
        ? prisma.membership.findMany({
            where: { organizationId, deletedAt: null },
            select: { id: true, user: { select: { firstName: true, lastName: true, email: true } } },
          })
        : Promise.resolve([]),
      admin
        ? prisma.employeeEvent.findMany({
            where: { organizationId, deletedAt: null, employee: { deletedAt: null }, ...eventAccessWhere(membership) },
            select: {
              id: true,
              employee: {
                select: {
                  firstName: true,
                  lastName: true,
                  hireDate: true,
                  createdAt: true,
                  probationDuration: true,
                  probationDurationUnit: true,
                },
              },
              eventTemplate: { select: { label: true, key: true } },
              triggerDate: true,
            },
            orderBy: { triggerDate: "desc" },
          })
        : Promise.resolve([]),
    ]);
  const tasks: (DashboardTask & { day: string })[] = scopedTasks
    .filter(
      (task) =>
        !(
          task.employeeEvent.eventTemplate.key === "fin_periode_essai" &&
          isProbationHistoricalAtEntry(task.employeeEvent.employee)
        ),
    )
    .map((task) => ({
      id: task.id,
      done: task.status === "DONE",
      ownerId: task.assignedMembershipId,
      label: task.label,
      dueDate: task.dueDate.toISOString(),
      day: dateKey(task.dueDate),
      eventId: task.employeeEvent.id,
      eventLabel: task.employeeEvent.eventTemplate.label,
      eventStart: dateKey(task.employeeEvent.triggerDate),
      employeeId: task.employeeEvent.employee.id,
      employeeName: `${task.employeeEvent.employee.firstName} ${task.employeeEvent.employee.lastName}`,
      assignedName: task.assignedMembership ? getUserDisplayName(task.assignedMembership.user) : null,
      schedule: admin
        ? {
            id: task.id,
            label: task.label,
            date: dateKey(task.dueDate),
            updated: task.updatedAt.toISOString(),
            status: task.status,
            deadlineType: task.deadlineType,
            proof: task.proofRequired,
            attached: task._count.attachments > 0,
            assigned: task.assignedMembership ? getUserDisplayName(task.assignedMembership.user) : null,
          }
        : undefined,
      isMine: task.assignedMembershipId === membership.id,
      canComplete: canUpdateTask(membership, task),
      proofRequired: task.proofRequired,
    }));
  const overdueCount = tasks.filter((t) => !t.done && t.day < day).length;
  const soonCount = tasks.filter((t) => !t.done && t.day >= day && t.day <= limit).length;
  const requests = pendingRequests.map((request) => ({
    id: request.id,
    employeeId: request.employee.id,
    employeeName: `${request.employee.firstName} ${request.employee.lastName}`,
    startDate: request.startDate.toISOString(),
    endDate: request.endDate.toISOString(),
    justification: request.status === "TO_REVIEW_JUSTIFICATION",
  }));
  const firstSteps = admin ? await prisma.auditLog.findMany({
    where:{organizationId,action:{in:["organization.created","cabinet.prepared"]}},
    select:{action:true,metadata:true},orderBy:{createdAt:"desc"},take:2,
  }) : [];
  const provider=(firstSteps.find(e=>e.action==="organization.created")?.metadata as {payrollProvider?:string}|null)?.payrollProvider;
  const hasBatch=firstSteps.some(e=>e.action==="cabinet.prepared");
  const internal=provider==="INTERNAL" && canUsePayroll(membership);
  const onboarding = admin && !hasBatch && (employeeCount===0 || searchParams.demarrage==="1" || (provider && !eventCount) || provider==="CABINET") ? (
    <details className="firstSteps" open={employeeCount===0 || (provider==="CABINET" && !eventCount)}>
      <summary><span>{employeeCount?"Que voulez-vous faire ?":"Bienvenue dans "+membership.organization.name}</span><Icon name="down"/></summary>
      <p>{internal ? "Le calcul des bulletins est en accès anticipé. Vérifiez la couverture du mois avant de démarrer. Le dépôt réel de DSN reste désactivé." :
        provider==="INTERNAL" ? "Le calcul interne n’est pas activé pour votre entreprise. Vous pouvez préparer les variables et importer les soldes du cabinet." :
        provider==="CABINET" ? "Votre cabinet peut continuer à produire les bulletins. Vous pouvez reprendre les soldes de congés et préparer les variables ici." :
        "Commencez par vos salariés et leurs demandes de congés. Vous pourrez choisir comment préparer la paie plus tard."}</p>
      <div className="firstActions">
        <Link href="/dashboard/employees/new"><Icon name="plus"/>{employeeCount?"Préparer une arrivée":"Ajouter un salarié"}</Link>
        <Link href={employeeCount?"/dashboard/portail":"/dashboard/employees/import"}><Icon name="users"/>{employeeCount?"Inviter mon équipe":"Importer mon équipe"}</Link>
        <Link href={internal?"/dashboard/payroll":"/dashboard/cabinet"}><Icon name="table"/>Préparer le mois</Link>
      </div>
      {employeeCount===0 ? <details className="firstDemo">
        <summary>Essayer avec une équipe fictive</summary>
        <p>Les salariés et les données de démonstration sont fictifs. Ne transmettez aucun exemple à votre cabinet.</p>
        <form action={generateDemoOrganization}><DemoOrgSubmitButton/></form>
      </details>:null}
    </details>
  ) : null;
  return (
    <DashboardWorkspace
      firstName={user.firstName || ""}
      today={today.toISOString()}
      admin={admin}
      employeeCount={employeeCount}
      tasks={tasks}
      requests={requests}
      overdueCount={overdueCount}
      soonCount={soonCount}
      initialFilter={searchParams.filter || (searchParams.view === "tasks" ? "all" : undefined)}
      activity={recentActivity.map((entry) => ({
        id: entry.id,
        label: AUDIT_LABELS[entry.action]?.(entry.metadata) || "Dossier mis à jour",
        actor: entry.actor ? getUserDisplayName(entry.actor) : null,
        date: entry.createdAt.toISOString(),
      }))}
      onboarding={onboarding}
      members={members.map((m) => ({ id: m.id, name: getUserDisplayName(m.user) }))}
      currentId={membership.id}
      journeys={journeys
        .filter((j) => j.eventTemplate.key !== "fin_periode_essai" || !isProbationHistoricalAtEntry(j.employee))
        .map((j) => ({
          id: j.id,
          name: `${j.employee.firstName} ${j.employee.lastName} · ${j.eventTemplate.label} · ${j.triggerDate.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`,
        }))}
    />
  );
}
