"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { AUTH_CONTEXT_COOKIE } from "@/lib/authContext";
import { prisma } from "@/lib/prisma";
import { dateKey } from "@/lib/pilotPlanning";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { validateAbsenceInTransaction } from "@/lib/absences/validation";
import { lockPayrollAbsenceChanges } from "@/lib/payroll/period-absence-safety";
import { currentGrant, eligibleRequests, freshMember } from "./data";

type GrantChange =
  | { member: string; revision: string; op: "revoke" }
  | { member: string; revision: string; op: "save"; from: string; until: string };
type Decision = { id: string; revision: string; version: string; op: "approve" | "reject"; reason?: string };
class Unavailable extends Error {}
const denied = "Cette action n’est plus disponible. Actualisez la page.";
const changed = "La demande a changé ou a déjà été traitée. Actualisez la page.";
const validId = (id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 120;
const failure = (error: unknown) => ({
  error:
    error instanceof Unavailable
      ? error.message
      : "Impossible d’enregistrer cette opération. Réessayez ou contactez les RH.",
});
async function session() {
  if (cookies().get(AUTH_CONTEXT_COOKIE)?.value === "employee") return null;
  return getCurrentMembership();
}
function refresh() {
  revalidatePath("/dashboard/manager");
  revalidatePath("/dashboard/absences");
}
export async function changeGrant(command: GrantChange) {
  const current = await session();
  if (
    !current ||
    !isOrganizationAdmin(current) ||
    !command ||
    !validId(command.member) ||
    command.member === current.id ||
    typeof command.revision !== "string" ||
    !["save", "revoke"].includes(command.op)
  )
    return { error: denied };
  const { organizationId, userId } = current;
  const membershipId = command.member;
  try {
    await prisma.$transaction(async (tx) => {
      // Même ordre que la gestion des membres. Les décisions verrouillent aussi l’appartenance concernée.
      await tx.$queryRaw`SELECT id FROM organizations WHERE id=${organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM memberships WHERE "organizationId"=${organizationId} AND id=${membershipId} FOR UPDATE`;
      const actor = await freshMember(tx, current);
      const target = await tx.membership.findFirst({
        where: { id: membershipId, organizationId, accessRole: "MEMBER", deletedAt: null, user: { deletedAt: null } },
        select: { userId: true },
      });
      if (!actor || !isOrganizationAdmin(actor) || !target || target.userId === userId) throw new Unavailable(denied);
      const where = { organizationId_membershipId: { organizationId, membershipId } };
      const prior = await tx.leaveDelegation.findUnique({ where });
      if ((prior?.revision ?? "") !== command.revision)
        throw new Unavailable("Cette délégation a été modifiée. Actualisez la page.");
      let revision = command.revision;
      if (command.op === "revoke") {
        if (!prior) throw new Unavailable(denied);
        await tx.leaveDelegation.delete({ where });
      } else {
        const startsOn = typeof command.from === "string" ? parseIsoDateOnly(command.from) : null;
        const endsOn = typeof command.until === "string" ? parseIsoDateOnly(command.until) : null;
        if (
          !startsOn ||
          !endsOn ||
          startsOn > endsOn ||
          endsOn < new Date(dateKey(new Date())) ||
          startsOn.getUTCFullYear() < 1 ||
          endsOn.getUTCFullYear() > 9999
        )
          throw new Unavailable("Choisissez une période valide qui ne soit pas déjà terminée.");
        const reports = await tx.employee.count({
          where: { organizationId, managerMembershipId: membershipId, deletedAt: null },
        });
        if (!reports) throw new Unavailable("Rattachez d’abord un salarié à ce responsable.");
        revision = randomUUID();
        const values = { startsOn, endsOn, revision };
        await tx.leaveDelegation.upsert({ where, create: { ...values, organizationId, membershipId }, update: values });
      }
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          organizationId,
          actorUserId: userId,
          entityType: "Membership",
          entityId: membershipId,
          action: command.op === "save" ? "leave.delegated" : "leave.revoked",
          metadata: {
            revision,
            prior: prior?.revision ?? null,
            ...(command.op === "save" ? { from: command.from, until: command.until } : {}),
          },
        },
      });
    });
  } catch (error) {
    return failure(error);
  }
  refresh();
  return { success: command.op === "save" ? "Délégation enregistrée." : "Délégation retirée." };
}

export async function decideLeave(command: Decision) {
  const current = await session();
  if (
    !current ||
    current.accessRole !== "MEMBER" ||
    !command ||
    !validId(command.id) ||
    !validId(command.revision) ||
    !validId(command.version) ||
    !["approve", "reject"].includes(command.op)
  )
    return { error: denied };
  const reason = typeof command.reason === "string" ? command.reason.trim() : "";
  if (command.op === "reject" && (!reason || reason.length > 500))
    return { error: "Indiquez le motif du refus en 500 caractères maximum." };
  const { id: membershipId, organizationId, userId: actorUserId } = current;
  const absenceId = command.id;
  try {
    await prisma.$transaction(
      async (tx) => {
        await lockPayrollAbsenceChanges(tx, organizationId);
        await tx.$queryRaw`SELECT m.id FROM memberships m JOIN organizations o ON o.id=m."organizationId" JOIN users u ON u.id=m."userId"
    WHERE m.id=${membershipId} AND m."organizationId"=${organizationId} FOR SHARE OF o,m,u`;
        const actor = await freshMember(tx, current);
        if (!actor) throw new Unavailable(denied);
        await tx.$queryRaw`SELECT a.id FROM absences a JOIN employees e ON e.id=a."employeeId" AND e."organizationId"=a."organizationId"
    WHERE a.id=${absenceId} AND a."organizationId"=${organizationId} AND e."managerMembershipId"=${membershipId} FOR UPDATE OF a,e`;
        const now = new Date();
        const grant = await currentGrant(tx, actor, now);
        if (!grant || grant.revision !== command.revision) throw new Unavailable(denied);
        const [request] = await eligibleRequests(tx, actor, now, absenceId);
        if (!request || request.version !== command.version) throw new Unavailable(changed);
        const auditMetadata = { by: "manager", membershipId, delegation: grant.revision };
        if (command.op === "approve") {
          await validateAbsenceInTransaction(tx, {
            organizationId,
            absenceId,
            actorUserId,
            auditMetadata,
            expectedVersion: command.version,
          });
        } else {
          await tx.absence.update({
            where: { id: absenceId },
            data: {
              status: "REJECTED",
              payrollImpactStatus: "PENDING",
              validatedByUserId: actorUserId,
              validatedAt: now,
              rejectedReason: reason,
            },
          });
          await tx.auditLog.create({
            data: {
              id: randomUUID(),
              organizationId,
              actorUserId,
              entityType: "Absence",
              entityId: absenceId,
              action: "absence.rejected",
              metadata: { ...auditMetadata, payrollImpactStatus: "PENDING" },
            },
          });
        }
      },
      { maxWait: 10000, timeout: 20000 },
    );
  } catch (error) {
    return failure(error);
  }
  refresh();
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/calendar/presences");
  revalidatePath("/dashboard/payroll");
  revalidatePath("/dashboard/cabinet");
  revalidatePath("/espace/absences");
  return {
    success:
      command.op === "approve"
        ? "Congé accepté."
        : "Refus enregistré. Le salarié peut consulter le motif dans son espace.",
  };
}
