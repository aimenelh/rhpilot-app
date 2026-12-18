import type { Membership, Prisma } from "@prisma/client";
import { siteCalendar } from "@/lib/workSitesData";
import { locationOn } from "@/lib/workSites";
import { prisma } from "@/lib/prisma";
import { getUserDisplayName } from "@/lib/displayName";
import { dateKey } from "@/lib/pilotPlanning";
import { toIsoDay } from "@/lib/payroll/bulletin/calendar";
import { loadActiveRules } from "@/lib/hr-rules/server";
import { governedDays } from "@/lib/hr-rules/engine";

type Db = Prisma.TransactionClient;
export type Actor = Pick<Membership, "id" | "userId" | "organizationId" | "accessRole">;
const dates = { startsOn: true, endsOn: true, revision: true } as const;
const person = { id: true, firstName: true, lastName: true, position: true } as const;
const byName = [{ lastName: "asc" as const }, { firstName: "asc" as const }];
const simpleLeave = {
  type: { in: ["PAID_LEAVE", "RTT"] },
  justificationRequired: false,
  justifications: { none: {} },
} satisfies Prisma.AbsenceWhereInput;

export async function freshMember(db: Db, actor: Actor) {
  return db.membership.findFirst({
    where: {
      id: actor.id,
      userId: actor.userId,
      organizationId: actor.organizationId,
      accessRole: actor.accessRole,
      deletedAt: null,
      user: { deletedAt: null },
      organization: { deletedAt: null },
    },
    select: { id: true, organizationId: true, userId: true, accessRole: true, user: { select: { email: true } } },
  });
}
type Manager = NonNullable<Awaited<ReturnType<typeof freshMember>>>;
export function teamScope(
  manager: Pick<Manager, "id" | "userId" | "organizationId" | "user">,
): Prisma.EmployeeWhereInput {
  const email = { equals: manager.user.email, mode: "insensitive" as const };
  return {
    organizationId: manager.organizationId,
    deletedAt: null,
    managerMembershipId: manager.id,
    employee_accounts: { none: { OR: [{ userId: manager.userId }, { email }] } },
    OR: [{ personalEmail: null }, { NOT: { personalEmail: email } }],
  };
}
export async function currentGrant(db: Db, manager: Manager, now: Date) {
  if (manager.accessRole !== "MEMBER") return null;
  const today = new Date(dateKey(now));
  return db.leaveDelegation.findFirst({
    where: {
      organizationId: manager.organizationId,
      membershipId: manager.id,
      startsOn: { lte: today },
      endsOn: { gte: today },
    },
    select: dates,
  });
}

// Même sélection pour la liste et la décision. Les notes, pièces, soldes et motifs médicaux restent côté RH.
export async function eligibleRequests(db: Db, manager: Manager, now: Date, id?: string) {
  if (manager.accessRole !== "MEMBER") return [];
  const organizationId = manager.organizationId;
  const pending = await db.absence.findMany({
    where: {
      id,
      organizationId,
      ...simpleLeave,
      employee: teamScope(manager),
      status: "TO_VALIDATE",
      payrollImpactStatus: "PENDING",
    },
    select: {
      id: true,
      employeeId: true,
      createdAt: true,
      updatedAt: true,
      startDate: true,
      endDate: true,
      type: true,
      employee: {
        select: {
          ...person,
          contractType: true,
          professionalCategory: true,
          hireDate: true,
          contractEndDate: true,
        },
      },
    },
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });
  if (!pending.length) return [];
  const [origin, rules] = await Promise.all([
    db.auditLog.findMany({
      where: {
        organizationId,
        entityType: "Absence",
        entityId: { in: pending.map((q) => q.id) },
        action: "absence.requested_by_employee",
      },
      select: { entityId: true, actorUserId: true, metadata: true },
    }),
    loadActiveRules(organizationId, now, db),
  ]);
  const requests = new Map(origin.map((r) => [r.entityId, r]));
  return pending
    .filter((q) => {
      const log = requests.get(q.id);
      if (
        !log?.actorUserId ||
        log.actorUserId === manager.userId ||
        (log.metadata as Prisma.JsonObject | null)?.employeeId !== q.employeeId
      )
        return false;
      if (
        toIsoDay(q.startDate) < dateKey(q.employee.hireDate) ||
        (q.employee.contractEndDate && toIsoDay(q.endDate) > dateKey(q.employee.contractEndDate))
      )
        return false;
      // Les propositions et arbitrages du moteur restent chez les RH.
      return !rules.some((rule) => governedDays(rule.spec, { ...q, absenceId: q.id }, q.employee) !== null);
    })
    .map((q) => ({
      id: q.id,
      employeeId: q.employeeId,
      name: q.employee.firstName + " " + q.employee.lastName,
      kind: q.type === "RTT" ? "RTT" : "Congés payés",
      start: toIsoDay(q.startDate),
      end: toIsoDay(q.endDate),
      requested: dateKey(q.createdAt),
      version: q.updatedAt.toISOString(),
    }));
}

function period(row: { startsOn: Date; endsOn: Date; revision: string } | null) {
  return row ? { from: toIsoDay(row.startsOn), until: toIsoDay(row.endsOn), revision: row.revision } : null;
}
async function ownerView(db: Db, actor: Manager) {
  const { organizationId } = actor;
  const members = await db.membership.findMany({
    where: { organizationId, deletedAt: null, accessRole: "MEMBER", user: { deletedAt: null } },
    select: {
      id: true,
      user: { select: { firstName: true, lastName: true, email: true } },
      leaveDelegation: { select: dates },
      managedEmployees: { where: { organizationId, deletedAt: null }, select: person, orderBy: byName },
    },
  });
  return members
    .map((m) => ({
      id: m.id,
      name: getUserDisplayName(m.user),
      email: m.user.email,
      staff: m.managedEmployees,
      grant: period(m.leaveDelegation),
    }))
    .sort(
      (a, b) =>
        Number(!!b.grant) - Number(!!a.grant) ||
        b.staff.length - a.staff.length ||
        a.name.localeCompare(b.name, "fr"),
    );
}
async function managerView(db: Db, actor: Manager, now: Date) {
  const { organizationId } = actor;
  const staff = await db.employee.findMany({ where: teamScope(actor), select: person, orderBy: byName });
  const grant = await currentGrant(db, actor, now);
  const pending = grant ? await eligibleRequests(db, actor, now) : [];
  const approved = pending.length
    ? await db.absence.findMany({
        where: {
          organizationId,
          ...simpleLeave,
          status: "VALIDATED",
          employee: teamScope(actor),
          startDate: { lte: new Date(pending.reduce((end, q) => (q.end > end ? q.end : end), pending[0].end)) },
          endDate: { gte: new Date(pending[0].start) },
        },
        select: { employeeId: true, startDate: true, endDate: true },
      })
    : [];
  const requests = pending.map((q) => ({
    ...q,
    overlap: new Set(
      approved
        .filter(
          (a) => a.employeeId !== q.employeeId && toIsoDay(a.startDate) <= q.end && toIsoDay(a.endDate) >= q.start,
        )
        .map((a) => a.employeeId),
    ).size,
  }));
  const today = dateKey(now);
  const locations = await siteCalendar(
    organizationId,
    staff.map((p) => p.id),
    today,
    db,
  );
  const staffSites = Object.fromEntries(staff.map((p) => [p.id, locationOn(locations.history[p.id], today)]));
  return { staff, grant: period(grant), requests, staffSites, sites: locations.options };
}
export async function loadWorkspace(current: Actor) {
  return prisma.$transaction(
    async (db) => {
      const actor = await freshMember(db, current);
      if (!actor) return null;
      const [check] = await db.$queryRaw<
        { ready: boolean }[]
      >`SELECT to_regclass('public.leave_delegations') IS NOT NULL AS ready`;
      if (!check?.ready) return { view: "unavailable" as const };
      const now = new Date();
      if (actor.accessRole !== "MEMBER")
        return { view: "admin" as const, managers: await ownerView(db, actor), today: dateKey(now) };
      const data = await managerView(db, actor, now);
      return data.staff.length ? { view: "team" as const, ...data } : null;
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export type AdminView = Extract<NonNullable<Awaited<ReturnType<typeof loadWorkspace>>>, { view: "admin" }>;
export type TeamView = Extract<NonNullable<Awaited<ReturnType<typeof loadWorkspace>>>, { view: "team" }>;
