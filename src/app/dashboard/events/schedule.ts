"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { prisma } from "@/lib/prisma";
import { ACTIVE_TASK_SCOPE } from "@/lib/activeTaskScope";
import { isProbationHistoricalAtEntry } from "@/lib/probationTracking";
import { dateKey, asDay, restriction, validateShift, type DateEdit, type EditResult } from "@/lib/pilotPlanning";

const stale = "Le parcours a changé. Actualisez la page avant de réessayer.";
export async function scheduleStages(eventId: string, edits: DateEdit[], undoReceipt?: string): Promise<EditResult> {
  const member = await getCurrentMembership();
  if (!member || !isOrganizationAdmin(member)) return { error: "Modification réservée aux administrateurs." };
  if (typeof eventId !== "string" || !eventId || eventId.length > 120) return { error: stale };
  const today = dateKey(new Date());
  if (undoReceipt !== undefined && (typeof undoReceipt !== "string" || undoReceipt.length !== 36))
    return { error: stale };
  const error = validateShift(edits, undoReceipt ? "0001-01-01" : today);
  if (error) return { error };
  const { organizationId, userId } = member;
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const access = await tx.membership.findFirst({
          where: { id: member.id, userId, organizationId, deletedAt: null },
          select: { accessRole: true },
        });
        if (!access || !isOrganizationAdmin(access)) throw new Error(stale);
        if (undoReceipt) {
          const previous = await tx.auditLog.findFirst({
            where: {
              id: undoReceipt,
              organizationId,
              actorUserId: userId,
              entityType: "EmployeeEvent",
              entityId: eventId,
              action: "employee_event.rescheduled",
            },
            select: { metadata: true },
          });
          const original = (previous?.metadata as { changes?: DateEdit[] } | null)?.changes;
          if (
            !Array.isArray(original) ||
            original.length !== edits.length ||
            edits.some((e) => !original.some((c) => c.id === e.id && c.to === e.from && c.from === e.to))
          )
            throw new Error(stale);
        }
        const tasks = await tx.task.findMany({
          where: { organizationId, employeeEventId: eventId, id: { in: edits.map((e) => e.id) }, ...ACTIVE_TASK_SCOPE },
          select: {
            id: true,
            updatedAt: true,
            dueDate: true,
            status: true,
            deadlineType: true,
            _count: { select: { attachments: true } },
            employeeEvent: {
              select: {
                eventTemplate: { select: { key: true } },
                employee: {
                  select: {
                    id: true,
                    createdAt: true,
                    hireDate: true,
                    probationDuration: true,
                    probationDurationUnit: true,
                  },
                },
              },
            },
          },
        });
        if (tasks.length !== edits.length) throw new Error(stale);
        const event = tasks[0].employeeEvent;
        if (event.eventTemplate.key === "fin_periode_essai" && isProbationHistoricalAtEntry(event.employee))
          throw new Error(stale);
        const changes: DateEdit[] = [];
        for (const edit of edits) {
          const t = tasks.find((s) => s.id === edit.id);
          if (
            !t ||
            t.updatedAt.toISOString() !== edit.updated ||
            dateKey(t.dueDate) !== edit.from ||
            restriction({ ...t, attached: t._count.attachments > 0 })
          )
            throw new Error(stale);
          const newDate = asDay(edit.to);
          const saved = await tx.task.update({
            where: { id: t.id, organizationId, employeeEventId: eventId, updatedAt: t.updatedAt },
            data: { dueDate: newDate },
            select: { updatedAt: true },
          });
          changes.push({ id: t.id, from: edit.from, to: edit.to, updated: saved.updatedAt.toISOString() });
        }
        const receipt = randomUUID();
        await tx.auditLog.create({
          data: {
            id: receipt,
            actorUserId: userId,
            organizationId,
            action: "employee_event.rescheduled",
            entityType: "EmployeeEvent",
            entityId: eventId,
            metadata: {
              ...(undoReceipt ? { reverses: undoReceipt } : {}),
              changes: changes.map(({ id, from, to }) => ({ id, from, to })),
            },
          },
        });
        return { employeeId: event.employee.id, receipt, changes };
      },
      { isolationLevel: "Serializable" },
    );
    for (const path of [
      "/dashboard",
      "/dashboard/calendar",
      "/dashboard/events",
      "/dashboard/events/" + eventId,
      "/dashboard/employees/" + result.employeeId,
    ])
      revalidatePath(path);
    return { changes: result.changes, receipt: result.receipt };
  } catch {
    return { error: "Modification impossible. Vérifiez les dates et actualisez le parcours." };
  }
}
