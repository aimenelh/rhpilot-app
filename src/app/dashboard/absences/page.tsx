import { siteCalendar } from "@/lib/workSitesData";
import { teamPatterns } from "@/lib/teamScheduleData";
import { territoryFromDepartment } from "@/lib/payroll/bulletin/period-loader";
import { dateKey, asDay } from "@/lib/pilotPlanning";
import { absenceCount } from "@/lib/absenceCoverage";
import type { PresenceLeave } from "@/lib/presence";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { prisma } from "@/lib/prisma";
import { latestRuleDecisions, pendingVerdicts } from "@/lib/hr-rules/server";
import AbsencesWorkspace, { type AbsenceWorkspaceItem } from "./AbsencesWorkspace";

export const metadata = { title: "Absences" };

export const dynamic = "force-dynamic";

function isAdmin(role: string) {
  return role === "OWNER" || role === "ADMIN";
}

export default async function AbsencesPage({
  searchParams,
}: {
  searchParams: { demande?: string; vue?: string; date?: string; site?: string };
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  if (!isOrganizationAdmin(membership)) redirect("/dashboard");

  const selected =
    typeof searchParams.demande === "string" && searchParams.demande.length <= 120 ? searchParams.demande : "";
  const scope = { organizationId: membership.organizationId, employee: { deletedAt: null } };
  const detail = {
    validatedBy: { select: { firstName: true, lastName: true } },
    employee: { select: { firstName: true, lastName: true, position: true } },
    // Jamais le fichier lui-même (stocké en base, jusqu'à plusieurs Mo) : la page n'a besoin
    // que de savoir s'il existe. Il s'ouvre via /api/absences/justifications/[id].
    justifications: {
      orderBy: { createdAt: "desc" as const },
      take: 1,
      select: { id: true, status: true, fileName: true, mimeType: true, sizeBytes: true, rejectionReason: true },
    },
  };
  const [staff, recent, requested, milestones, patterns, locations] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId: membership.organizationId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, position: true, hireDate: true, contractEndDate: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.absence.findMany({
      where: scope,
      include: detail,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      take: 500,
    }),
    selected ? prisma.absence.findFirst({ where: { ...scope, id: selected }, include: detail }) : Promise.resolve(null),
    searchParams.vue === "planning"
      ? prisma.employeeEvent.findMany({
          where: { organizationId: membership.organizationId, deletedAt: null, employee: { deletedAt: null } },
          select: { id: true, employeeId: true, triggerDate: true, eventTemplate: { select: { label: true } } },
        })
      : Promise.resolve([]),
    searchParams.vue === "planning" ? teamPatterns(membership.organizationId) : null,
    searchParams.vue === "planning" ? siteCalendar(membership.organizationId) : undefined,
  ]);
  const employees = staff.map(({ hireDate, contractEndDate, ...person }) => ({
    ...person,
    pattern: patterns?.get(person.id),
    from: dateKey(hireDate),
    until: contractEndDate ? dateKey(contractEndDate) : null,
  }));
  // La limite d'historique ne doit écarter aucune demande en attente.
  const olderPending =
    recent.length < 500 || searchParams.vue === "planning"
      ? []
      : await prisma.absence.findMany({
          where: {
            ...scope,
            id: { notIn: recent.map((a) => a.id) },
            status: { in: ["TO_VALIDATE", "TO_PROVIDE_JUSTIFICATION", "TO_REVIEW_JUSTIFICATION"] },
          },
          include: detail,
          orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
        });
  const inbox = [...recent, ...olderPending];
  const absences = requested && !inbox.some((a) => a.id === requested.id) ? [requested, ...inbox] : inbox;
  // Pour les autres dates hors historique, seuls les champs du planning sont utiles.
  const entries =
    recent.length < 500
      ? recent
      : await prisma.absence.findMany({
          where: { ...scope, status: { not: "REJECTED" } },
          select: {
            id: true,
            type: true,
            employeeId: true,
            startDate: true,
            endDate: true,
            returnDate: true,
            returnReasonCode: true,
            status: true,
          },
        });
  const coverage: PresenceLeave[] = entries
    .filter((item) => item.status !== "REJECTED")
    .map((item) => {
      const returned =
        item.returnDate &&
        item.returnReasonCode !== "02" &&
        item.returnDate > item.startDate &&
        item.returnDate <= item.endDate;
      const last = returned ? new Date(item.returnDate!.getTime() - 86400000) : item.endDate;
      return {
        id: item.id,
        type: item.type,
        employeeId: item.employeeId,
        start: item.startDate.toISOString().slice(0, 10),
        end: last.toISOString().slice(0, 10),
        approved: item.status === "VALIDATED",
      };
    });

  // Les règles de congés ne doivent jamais empêcher la page de s'afficher.
  const [verdicts, decisions] = await Promise.all([
    pendingVerdicts(membership.organizationId).catch(() => ({})),
    latestRuleDecisions(
      membership.organizationId,
      absences.map((absence) => absence.id),
    ).catch(() => new Map()),
  ]);

  const normalized: AbsenceWorkspaceItem[] = absences.map((absence) => {
    const justification = absence.justifications[0] ?? null;
    const decision = decisions.get(absence.id);
    return {
      id: absence.id,
      version: absence.updatedAt?.toISOString(),
      reviewer: [absence.validatedBy?.firstName, absence.validatedBy?.lastName].filter(Boolean).join(" "),
      employeeId: absence.employeeId,
      employeeName: `${absence.employee.firstName} ${absence.employee.lastName}`.trim(),
      employeePosition: absence.employee.position,
      type: absence.type,
      startDate: absence.startDate.toISOString(),
      endDate: absence.endDate.toISOString(),
      status: absence.status,
      justificationRequired: absence.justificationRequired,
      notes: absence.notes,
      rejectedReason: absence.rejectedReason,
      payrollImpactStatus: absence.payrollImpactStatus,
      lastWorkedDate: absence.lastWorkedDate?.toISOString() ?? null,
      subrogationStartDate: absence.subrogationStartDate?.toISOString() ?? null,
      subrogationEndDate: absence.subrogationEndDate?.toISOString() ?? null,
      workAccidentDate: absence.workAccidentDate?.toISOString() ?? null,
      returnDate: absence.returnDate?.toISOString() ?? null,
      returnReasonCode: absence.returnReasonCode,
      ruleVerdict: (verdicts as Record<string, AbsenceWorkspaceItem["ruleVerdict"]>)[absence.id] ?? null,
      ruleDecision: decision
        ? {
            decision: decision.decision,
            decidedBy: decision.decidedBy,
            followedRules: decision.followedRules,
            hrExplanation: decision.hrExplanation,
            createdAt: decision.createdAt.toISOString(),
          }
        : null,
      justification: justification
        ? {
            id: justification.id,
            status: justification.status,
            fileName: justification.fileName,
            mimeType: justification.mimeType,
            sizeBytes: justification.sizeBytes,
            // Un document déposé renseigne toujours son type et sa taille avec sa clé de stockage.
            hasFile: Boolean(justification.mimeType && justification.sizeBytes),
            rejectionReason: justification.rejectionReason,
          }
        : null,
    };
  });

  const now = asDay(dateKey(new Date()));
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  const initialStats = {
    today: absenceCount(employees, coverage, dateKey(now)).absent,
    pending: coverage.filter((entry) => !entry.approved).length,
    justificationAttention: absences.filter((absence) => {
      if (!absence.justificationRequired || absence.status === "REJECTED") return false;
      const latest = absence.justifications[0];
      return !latest || latest.status !== "VALIDATED";
    }).length,
    validatedThisMonth: coverage.filter(
      (entry) =>
        entry.approved &&
        entry.start <= monthEnd.toISOString().slice(0, 10) &&
        entry.end >= monthStart.toISOString().slice(0, 10),
    ).length,
  };

  return (
    <AbsencesWorkspace
      key={[selected, searchParams.vue, searchParams.date].join("-")}
      view={searchParams.vue}
      initialDay={searchParams.date}
      locations={locations} initialSite={searchParams.site}
      employees={employees}
      holidays={
        patterns
          ? {
              workedSolidarityDay: membership.organization.workedSolidarityDay,
              alsaceMoselle: territoryFromDepartment(membership.organization.payrollDepartment ?? "").alsaceMoselle,
            }
          : undefined
      }
      initialId={requested?.id}
      markers={milestones
        .filter((m) => !/absence|congé|arrêt/i.test(m.eventTemplate.label))
        .map((m) => ({
          id: m.id,
          day: dateKey(m.triggerDate),
          employeeId: m.employeeId,
          label: m.eventTemplate.label,
        }))}
      coverage={coverage}
      absences={normalized}
      isAdmin={isAdmin(membership.accessRole)}
      initialStats={initialStats}
    />
  );
}
