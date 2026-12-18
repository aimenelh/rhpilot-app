import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dateKey } from "@/lib/pilotPlanning";
import { closedBalances } from "@/lib/employee-space/latestBalances";
import { addDays, monthBounds, toIsoDay } from "@/lib/payroll/bulletin/calendar";
import { territoryFromDepartment } from "@/lib/payroll/bulletin/period-loader";
import { cabinetAvailable } from "./availability";
import { projectLeave, weekdayMask, type LeaveSource, type LeaveCalendar, type RequestDates } from "./leave";

type Db = Prisma.TransactionClient;
export async function leaveContexts(
  db: Db,
  organizationId: string,
  ids: string[],
  today: string,
  ready?: boolean,
) {
  const results = new Map<string, { reference: LeaveSource | null; calendar: LeaveCalendar }>();
  if (!ids.length) return results;
  const scope = { organizationId, employeeId: { in: ids } };
  const enabled = ready ?? (await cabinetAvailable(db));
  const [bulletins, profiles, imports, settings, plans] = await Promise.all([
    closedBalances(db, organizationId, ids, today),
    enabled ? db.cabinetProfile.findMany({ where: scope, select: { employeeId: true, weekdays: true } }) : [],
    enabled
      ? db.cabinetBalance.findMany({
          where: { ...scope, asOf: { lte: new Date(today) } },
          distinct: ["employeeId"],
          orderBy: [{ asOf: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        })
      : [],
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        paidLeaveMethod: true,
        paidLeaveWorkingDays: true,
        workedSolidarityDay: true,
        payrollDepartment: true,
      },
    }),
    db.payrollProfile.findMany({
      where: scope,
      select: { employeeId: true, weeklySchedule: true, effectiveFrom: true, effectiveUntil: true },
      orderBy: { effectiveFrom: "desc" },
    }),
  ]);
  const links = new Map(profiles.map((p) => [p.employeeId, p]));
  const last = new Map(imports.map((r) => [r.employeeId, r]));
  const schedules = new Map<string, LeaveCalendar["profiles"]>();
  for (const p of plans) {
    const employeePlans = schedules.get(p.employeeId) ?? [];
    employeePlans.push({
      start: toIsoDay(p.effectiveFrom),
      end: p.effectiveUntil ? toIsoDay(p.effectiveUntil) : null,
      week: p.weeklySchedule,
    });
    schedules.set(p.employeeId, employeePlans);
  }
  for (const id of ids) {
    const locked = bulletins.get(id),
      external = last.get(id),
      profile = links.get(id);
    let reference: LeaveSource | null = null;
    if (locked) {
      const b = locked.balances;

      reference = {
        source: "BULLETIN",
        asOf: monthBounds(locked.year, locked.month).last,
        earned: b.previousAcquired,
        taken: b.previousTaken,
        remaining: b.previousAcquired - b.previousTaken,
        accruing: b.currentAcquired - b.currentTaken,
        method: settings.paidLeaveMethod === "OUVRES" ? "OUVRES" : "OUVRABLES",
      };
    }
    if (external && (!reference || toIsoDay(external.asOf) > reference.asOf)) {
      reference = {
        source: "CABINET",
        asOf: toIsoDay(external.asOf),
        method: external.unit === "OUVRES" ? "OUVRES" : "OUVRABLES",
        remaining: Number(external.remaining),
        accruing: external.accruing === null ? null : Number(external.accruing),
      };
    }
    const calendar: LeaveCalendar = {
      method: reference?.method ?? (settings.paidLeaveMethod === "OUVRES" ? "OUVRES" : "OUVRABLES"),
      companyWeek:
        reference?.source === "CABINET" && external?.companyWeek
          ? weekdayMask(external.companyWeek)
          : Array.isArray(settings.paidLeaveWorkingDays)
            ? (settings.paidLeaveWorkingDays as boolean[])
            : null,
      weekdays: profile?.weekdays ?? null,
      profiles: schedules.get(id) ?? [],
      holidays: {
        workedSolidarityDay: settings.workedSolidarityDay,
        alsaceMoselle: territoryFromDepartment(settings.payrollDepartment ?? "").alsaceMoselle,
      },
    };
    results.set(id, { reference, calendar });
  }
  return results;
}

export async function leaveView(
  organizationId: string,
  employeeId: string,
  options: { db?: Db; proposal?: RequestDates; exclude?: string; today?: string } = {},
) {
  const db = options.db ?? prisma;
  const today = options.today ?? dateKey(new Date());
  const { reference, calendar } = (await leaveContexts(db, organizationId, [employeeId], today)).get(
    employeeId,
  )!;
  const since = reference ? addDays(reference.asOf, 1) : today;
  const rows = await db.absence.findMany({
    where: {
      organizationId,
      employeeId,
      type: "PAID_LEAVE",
      status: { not: "REJECTED" },
      endDate: { gte: new Date(addDays(since, -31)) },
      ...(options.exclude ? { id: { not: options.exclude } } : {}),
    },
    orderBy: { startDate: "asc" },
    select: { id: true, startDate: true, endDate: true, status: true },
  });
  return projectLeave(
    reference,
    calendar,
    rows.map((r) => ({ id: r.id, start: toIsoDay(r.startDate), end: toIsoDay(r.endDate), status: r.status })),
    today,
    options.proposal,
  );
}
