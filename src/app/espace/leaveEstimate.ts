"use server";

import { employeeSessionOrError } from "@/lib/employee-space/session";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { prisma } from "@/lib/prisma";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { toIsoDay } from "@/lib/payroll/bulletin/calendar";
import { leaveView } from "@/lib/cabinet/leave-server";
import type { LeaveView } from "@/lib/cabinet/leave";

function summary({ rows: _rows, ...view }: LeaveView, admin = false) {
  return {
    ...view,
    estimate: view.estimate ? { ...view.estimate, issue: admin ? view.estimate.issue : null } : null,
  };
}
export async function estimateOwnLeave(start: string, end: string) {
  const session = await employeeSessionOrError();
  if ("error" in session) return null;
  if (typeof start !== "string" || typeof end !== "string") return null;
  const from = parseIsoDateOnly(start),
    to = parseIsoDateOnly(end);
  if (!from || !to || to < from || +to - +from > 366 * 86400000) return null;
  return summary(
    await leaveView(session.account.organizationId, session.account.employeeId, { proposal: { start, end } }),
  );
}

export async function estimateRequestedLeave(id: string) {
  const membership = await getCurrentMembership();
  if (!membership || !isOrganizationAdmin(membership) || typeof id !== "string") return null;
  const { organizationId } = membership;
  const row = await prisma.absence.findFirst({
    where: { id, organizationId, type: "PAID_LEAVE", status: "TO_VALIDATE", employee: { deletedAt: null } },
    select: { employeeId: true, startDate: true, endDate: true },
  });
  if (!row) return null;
  return summary(
    await leaveView(organizationId, row.employeeId, {
      exclude: id,
      proposal: { start: toIsoDay(row.startDate), end: toIsoDay(row.endDate) },
    }),
    true,
  );
}
