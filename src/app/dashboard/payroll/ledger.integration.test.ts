import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { monthlyLedger, spanInMonth } from "@/lib/payroll/monthly-ledger";
import { ledgerAction } from "./ledgerActions";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/payrollAccess", () => ({ getPayrollMembership: auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("arrête le décompte à la veille de la reprise et borne l'absence au mois", () => {
  const a = {
    startDate: new Date("2026-11-29"),
    endDate: new Date("2027-01-01"),
    returnDate: new Date("2026-12-04"),
    type: "SICK_LEAVE",
    returnReasonCode: "01",
  };
  expect(spanInMonth(a, new Date("2026-12-01"), new Date("2026-12-31"))?.value).toBe(3);
  expect(spanInMonth(a, new Date("2027-01-01"), new Date("2027-01-31"))).toBeNull();
});
describe.skipIf(!process.env.DATABASE_URL)("Contrôles mensuels des variables", () => {
  const organizationId = randomUUID(),
    userId = randomUUID(),
    employeeId = randomUUID(),
    id = randomUUID(),
    period = { id, month: 12, year: 2026, status: "DRAFT" };
  const fetch = () => monthlyLedger(prisma, organizationId, period);
  const save = { kind: "save" as const, employeeId, code: "ACTIVITY_BONUS", raw: "120,40" };
  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1"].includes(db.hostname) || !/(test|ci)/.test(db.pathname))
      throw Error("Base locale de test requise");
    await prisma.organization.create({ data: { id: organizationId, name: "Paie de test" } });
    await prisma.user.create({ data: { id: userId, email: userId + "@example.invalid" } });
    await prisma.employee.create({
      data: {
        id: employeeId,
        organizationId,
        firstName: "=1+2",
        lastName: "Test;Paie",
        hireDate: new Date("2026-01-01"),
      },
    });
    await prisma.payrollPeriod.create({ data: { ...period, organizationId } });
    await prisma.absence.create({
      data: {
        id: randomUUID(),
        organizationId,
        employeeId,
        type: "PAID_LEAVE",
        status: "VALIDATED",
        startDate: new Date("2026-12-02"),
        endDate: new Date("2026-12-04"),
      },
    });
    auth.mockResolvedValue({ organizationId, userId, accessRole: "OWNER" });
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { organizationId } });
    await prisma.payrollVariable.deleteMany({ where: { organizationId } });
    await prisma.payrollPeriod.deleteMany({ where: { organizationId } });
    await prisma.absence.deleteMany({ where: { organizationId } });
    await prisma.employee.deleteMany({ where: { organizationId } });
    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  });
  it("refuse un compte sans accès, une entreprise étrangère ou une saisie hors contrat", async () => {
    const { revision } = await fetch();
    auth.mockResolvedValueOnce(null);
    expect(await ledgerAction(id, revision, save)).toHaveProperty("error");
    auth.mockResolvedValueOnce({ organizationId: randomUUID(), userId, accessRole: "OWNER" });
    expect(await ledgerAction(id, revision, save)).toHaveProperty("error");
    expect(await ledgerAction(id, revision, { ...save, employeeId: randomUUID() })).toHaveProperty("error");
    expect(await ledgerAction(id, revision, { ...save, raw: "-8" })).toHaveProperty("error");
  });
  it("crée, vérifie ligne par ligne, refuse les révisions périmées, exporte et invalide une ligne modifiée", async () => {
    let list = await fetch();
    expect(list.rows[0].value).toBe(3);
    expect(await ledgerAction(id, list.revision, save)).toHaveProperty("success");
    expect(await ledgerAction(id, list.revision, { kind: "all", checked: true })).toHaveProperty("error");
    list = await fetch();
    expect(await ledgerAction(id, list.revision, save)).toHaveProperty("error");
    expect(
      await ledgerAction(id, list.revision, { kind: "check", version: list.rows[0].version, checked: true }),
    ).toHaveProperty("success");
    list = await fetch();
    expect(list.rows.map((r) => r.checked)).toEqual([true, false]);
    expect(await ledgerAction(id, list.revision, { kind: "export" })).toHaveProperty("error");
    expect(await ledgerAction(id, list.revision, { kind: "all", checked: true })).toHaveProperty("success");
    list = await fetch();
    const result = await ledgerAction(id, list.revision, { kind: "export" });
    if ("error" in result) throw Error(result.error);
    expect(result.csv).toContain('"120,4"');
    expect(result.csv).toContain('"\'=1+2 Test;Paie"');
    expect(await ledgerAction(id, list.revision, { ...save, existing: list.rows[1].id, raw: "265" })).toHaveProperty(
      "success",
    );
    list = await fetch();
    expect(list.rows.map((r) => r.checked)).toEqual([true, false]);
    expect(await ledgerAction(id, list.revision, { kind: "all", checked: false })).toHaveProperty("success");
    expect((await fetch()).rows.every((r) => !r.checked)).toBe(true);
  });
  it("protège une période clôturée", async () => {
    const locked = { ...period, status: "LOCKED" };
    await prisma.payrollPeriod.update({ where: { id }, data: { status: locked.status } });
    const { revision } = await monthlyLedger(prisma, organizationId, locked);
    expect(await ledgerAction(id, revision, { kind: "all", checked: true })).toHaveProperty("error");
    expect(await ledgerAction(id, revision, save)).toHaveProperty("error");
  });
});
