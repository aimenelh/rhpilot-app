import { prisma } from "@/lib/prisma";
import { cabinetAvailable } from "./cabinet/availability";
import { getUserDisplayName } from "./displayName";
import { toIsoDay } from "./payroll/bulletin/calendar";
import { daysOfWeek, type TeamPattern } from "./teamSchedule";

export async function teamPatterns(organizationId: string) {
  const where = { organizationId, employee: { deletedAt: null } };
  const [people, links] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId, deletedAt: null },
      select: {
        id: true,
        managerMembership: {
          select: {
            id: true,
            deletedAt: true,
            user: { select: { firstName: true, lastName: true, email: true, deletedAt: true } },
          },
        },
        payroll_profiles: {
          where: { organizationId },
          select: { effectiveFrom: true, effectiveUntil: true, weeklySchedule: true },
          orderBy: { effectiveFrom: "desc" },
        },
      },
    }),
    cabinetAvailable().then((ready) =>
      ready ? prisma.cabinetProfile.findMany({ where, select: { employeeId: true, weekdays: true } }) : [],
    ),
  ]);
  const fallback = new Map(links.map((p) => [p.employeeId, p.weekdays]));
  const result = new Map<string, TeamPattern>();
  for (const p of people) {
    const m = p.managerMembership;
    result.set(p.id, {
      manager: m && !m.deletedAt && !m.user.deletedAt ? { id: m.id, label: getUserDisplayName(m.user) } : null,
      weekdays: fallback.get(p.id) ?? null,
      contracts: p.payroll_profiles.map((c) => ({
        from: toIsoDay(c.effectiveFrom),
        until: c.effectiveUntil ? toIsoDay(c.effectiveUntil) : null,
        days: daysOfWeek(c.weeklySchedule),
      })),
    });
  }
  return result;
}
