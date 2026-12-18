import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { dailyPlan, daysOfWeek, inTeam, managerOptions, type TeamMember } from "./teamSchedule";
import { dateStrip, holiday, groupByPerson } from "./presence";

const day = "2026-12-18"; // vendredi
const from = "2026-01-01";
const staff = (id: string, weekdays: string | null = "12345", manager: string | null = null): TeamMember => ({
  id,
  from,
  until: null,
  pattern: { manager: manager ? { id: manager, label: manager } : null, contracts: [], weekdays },
});

describe("Planning des présences par équipe", () => {
  it("applique l’horaire du contrat en vigueur et les jours du cabinet en l’absence d’horaire", () => {
    const p = staff("A", "5");
    p.pattern!.contracts = [
      { from: day, until: null, days: daysOfWeek([6, 0, 6, 0, 0, 0, 0]) },
      { from, until: "2026-12-17", days: null },
    ];
    const plan = (d: string) => dailyPlan([p], new Map(), d, false);
    expect(plan("2026-12-11").total).toBe(1);
    expect(plan(day).statuses.get("A")).toBe("Jour non travaillé");
    expect(plan("2026-12-21").active).toEqual([p]);
    expect(plan("2026-12-22").total).toBe(0);
  });
  it("sépare les horaires manquants ou invalides et les jours de repos, y compris le week-end", () => {
    const bad = staff("A");
    bad.pattern!.contracts = [{ from, until: null, days: daysOfWeek([0, 0, 0, 0, 0, 0, 0]) }];
    const p = dailyPlan([bad, staff("B", null), staff("C", "6"), staff("D", "12345")], new Map(), "2026-12-19", false);
    expect(p.unknown.map((q) => q.id)).toEqual(["A", "B"]);
    expect(p.active.map((q) => q.id)).toEqual(["C"]);
    expect(p.total).toBe(1);
  });
  it("ne retire chaque salarié qu’une fois et exclut les personnes hors contrat", () => {
    const a = staff("A"),
      b = staff("B"),
      c = staff("C"),
      d = staff("D"),
      e = staff("E", "34");
    a.until = day;
    c.from = "2026-12-19";
    d.until = "2026-12-17";
    const leave = (employeeId: string, approved = false) => ({ employeeId, approved, start: day, end: day });
    const absences = groupByPerson([
      leave("A", true),
      leave("A"),
      leave("A", true),
      leave("B"),
      leave("B"),
      leave("C", true),
      leave("D", true),
      leave("E"),
    ]);
    const result = dailyPlan([a, b, c, d, e], absences, day, false);
    expect(result).toMatchObject({ total: 2, active: [b], off: [a], pending: [b], after: 0, unknown: [] });
  });
  it("distingue les calendriers des entreprises", () => {
    expect(holiday("2026-12-26", { alsaceMoselle: true })).toBe(true);
    expect(holiday("2026-12-26")).toBe(false);
    expect(dateStrip("2026-05-22", 2, false)).toEqual(["2026-05-22", "2026-05-26"]);
    expect(dateStrip("2026-05-22", 2, false, { workedSolidarityDay: true })).toEqual(["2026-05-22", "2026-05-25"]);
    expect(dailyPlan([staff("A")], new Map(), "2026-12-25", true).total).toBe(0);
  });
  it("filtre les équipes, y compris les salariés sans responsable", () => {
    const people = [staff("1", "5", "Sofia"), staff("2", "5", "Élie"), staff("3"), staff("4", "5", "Sofia")];
    expect(managerOptions(people)).toHaveLength(3);
    expect(people.filter((p) => inTeam(p, "Sofia")).map((p) => p.id)).toEqual(["1", "4"]);
    expect(people.filter((p) => inTeam(p, "none"))).toEqual([people[2]]);
    expect(people.every((p) => inTeam(p, ""))).toBe(true);
  });
});

function localDatabase() {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    return ["localhost", "127.0.0.1"].includes(url.hostname) && /^\/rhpilot_(test|ci)$/.test(url.pathname);
  } catch {
    return false;
  }
}
it.skipIf(!localDatabase())("limite les données aux jours et responsables de l’entreprise active", async () => {
  const { prisma } = await import("./prisma");
  const { teamPatterns } = await import("./teamScheduleData");
  const organizationId = randomUUID(),
    other = randomUUID(),
    userId = randomUUID();
  const orgIds = { in: [organizationId, other] };
  try {
    await prisma.organization.createMany({
      data: [organizationId, other].map((id) => ({ id, name: "Test planning" })),
    });
    await prisma.user.create({
      data: {
        id: userId,
        authProviderId: userId,
        email: userId + "@example.invalid",
        firstName: "Sara",
        lastName: "Martin",
      },
    });
    const manager = await prisma.membership.create({ data: { userId, organizationId, accessRole: "MEMBER" } });
    const common = { organizationId, firstName: "Alex", lastName: "Test", hireDate: new Date(from) };
    const { id: employeeId } = await prisma.employee.create({ data: { ...common, managerMembershipId: manager.id } });
    await prisma.employee.createMany({
      data: [
        { ...common, organizationId: other },
        { ...common, deletedAt: new Date() },
      ],
    });
    await prisma.cabinetProfile.create({ data: { employeeId, organizationId, reference: "TEST", weekdays: "12345" } });
    await prisma.payrollProfile.create({
      data: {
        id: randomUUID(),
        organizationId,
        employeeId,
        effectiveFrom: common.hireDate,
        weeklySchedule: [7, 7, 0, 7, 7, 0, 0],
        baseSalaryCents: 234500,
      },
    });
    const result = await teamPatterns(organizationId);
    expect([...result]).toEqual([
      [
        employeeId,
        {
          manager: { id: manager.id, label: "Sara Martin" },
          weekdays: "12345",
          contracts: [{ from, until: null, days: "1245" }],
        },
      ],
    ]);
    await prisma.membership.update({ where: { id: manager.id }, data: { deletedAt: new Date() } });
    expect((await teamPatterns(organizationId)).get(employeeId)?.manager).toBeNull();
  } finally {
    await prisma.payrollProfile.deleteMany({ where: { organizationId } });
    await prisma.employee.deleteMany({ where: { organizationId: orgIds } });
    await prisma.membership.deleteMany({ where: { organizationId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.organization.deleteMany({ where: { id: orgIds } });
  }
});
