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

export default async function AbsencesPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  if (!isOrganizationAdmin(membership)) redirect("/dashboard");

  const [employees, absences] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId: membership.organizationId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, position: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.absence.findMany({
      where: { organizationId: membership.organizationId },
      include: {
        employee: { select: { firstName: true, lastName: true, position: true } },
        // Jamais le fichier lui-même (stocké en base, jusqu'à plusieurs Mo) : la page n'a besoin
        // que de savoir s'il existe. Il s'ouvre via /api/absences/justifications/[id].
        justifications: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, status: true, fileName: true, mimeType: true, sizeBytes: true, rejectionReason: true },
        },
      },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      take: 500,
    }),
  ]);

  // Les règles de congés ne doivent jamais empêcher la page de s'afficher.
  const [verdicts, decisions] = await Promise.all([
    pendingVerdicts(membership.organizationId).catch(() => ({})),
    latestRuleDecisions(membership.organizationId, absences.map((absence) => absence.id)).catch(() => new Map()),
  ]);

  const normalized: AbsenceWorkspaceItem[] = absences.map((absence) => {
    const justification = absence.justifications[0] ?? null;
    const decision = decisions.get(absence.id);
    return {
      id: absence.id,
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
        ? { decision: decision.decision, decidedBy: decision.decidedBy, followedRules: decision.followedRules, hrExplanation: decision.hrExplanation, createdAt: decision.createdAt.toISOString() }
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

  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayEnd = new Date(todayStart);
  todayEnd.setUTCHours(23, 59, 59, 999);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  const initialStats = {
    today: absences.filter((absence) => absence.status !== "REJECTED" && absence.startDate <= todayEnd && absence.endDate >= todayStart).length,
    pending: absences.filter((absence) => !["VALIDATED", "REJECTED"].includes(absence.status)).length,
    justificationAttention: absences.filter((absence) => {
      if (!absence.justificationRequired) return false;
      const latest = absence.justifications[0];
      return !latest || latest.status !== "VALIDATED";
    }).length,
    validatedThisMonth: absences.filter((absence) => absence.status === "VALIDATED" && absence.startDate <= monthEnd && absence.endDate >= monthStart).length,
  };

  return (
    <div className="max-w-none">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">Gestion RH</p>
          <h1 className="mt-1 text-2xl font-semibold text-ink">Absences</h1>
          <p className="mt-1 max-w-3xl text-sm text-ink-soft">
            Planning des absences de l’équipe, demandes à traiter et suivi des justificatifs.
          </p>
        </div>
        <p className="text-xs text-ink-faint">{employees.length} salarié{employees.length > 1 ? "s" : ""} actif{employees.length > 1 ? "s" : ""} · {absences.length} absence{absences.length > 1 ? "s" : ""} enregistrée{absences.length > 1 ? "s" : ""}</p>
      </div>

      <AbsencesWorkspace
        employees={employees}
        absences={normalized}
        isAdmin={isAdmin(membership.accessRole)}
        initialStats={initialStats}
      />
    </div>
  );
}
