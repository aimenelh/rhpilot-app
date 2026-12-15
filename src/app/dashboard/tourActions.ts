"use server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Mémorise sur le compte que la visite de découverte a été vue ou passée. */
export async function markDiscoveryTourCompleted(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await prisma.user
    .update({ where: { id: user.id }, data: { discoveryTourCompletedAt: new Date() } })
    .catch(() => undefined);
}

import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin, employeeAccessWhere, eventAccessWhere } from "@/lib/accessPolicy";
export async function readDiscoveryProgress() {
  const m = await getCurrentMembership();
  if (!m) return null;
  const admin = isOrganizationAdmin(m);
  const [employee, event, settings] = await Promise.all([
    prisma.employee.findFirst({
      where: { organizationId: m.organizationId, deletedAt: null, ...employeeAccessWhere(m) },
      orderBy: [{ isDemoData: "asc" }, { createdAt: "desc" }],
      select: { id: true },
    }),
    prisma.employeeEvent.findFirst({
      where: {
        organizationId: m.organizationId,
        deletedAt: null,
        employee: { deletedAt: null },
        ...eventAccessWhere(m),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, employeeId: true },
    }),
    admin
      ? prisma.organization.findUnique({ where: { id: m.organizationId }, select: { conventionCollective: true } })
      : null,
  ]);
  return {
    employeeId: employee?.id,
    journey: event ? { employee: event.employeeId, id: event.id } : null,
    configured: !!settings?.conventionCollective && !!m.functionalRole,
  };
}
