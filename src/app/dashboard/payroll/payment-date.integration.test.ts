import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { resetDemoPayroll } from "@/lib/payroll/demo-payroll";
import { prepareDsnP26V01 } from "@/lib/payroll/dsn-preparation";
import { readPayslipDocument } from "@/lib/payroll/payslip-storage";
import { createDemoOrganization, DEMO_RULE } from "../../../../scripts/payroll/demo-payroll-scenario";
import { reopenPayrollPeriodAction } from "./periodActions";
import { closePayrollPeriodAction, runPayrollCalculation } from "./entryActions";
import { generatePayslipsFromLockedSnapshotAction } from "./generatePayslipsFromLockedSnapshotAction";
import { saveDsnOrganizationSettings } from "./dsn/dsnActions";

const session = vi.hoisted(() => ({ member: vi.fn(), user: vi.fn() }));
vi.mock("@/lib/payrollAccess", () => ({ getPayrollMembership: session.member }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: session.user }));

const today = new Date("2026-12-17T12:00:00Z");
describe.skipIf(!process.env.DATABASE_URL)("Clôture de décembre et paiement de janvier sur PostgreSQL", () => {
  let organizationId: string;
  beforeEach(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1"].includes(db.hostname) || !/(test|ci)/.test(db.pathname)) throw new Error("Base locale de test requise");
    vi.stubEnv("DSN_PII_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    vi.stubEnv("DOCUMENT_ENCRYPTION_KEY", Buffer.alloc(32, 4).toString("base64"));
    const id = randomUUID();
    await prisma.user.create({ data: { id, email: id + "@example.invalid" } });
    organizationId = await createDemoOrganization(today);
    session.user.mockResolvedValue({ id });
    session.member.mockResolvedValue({ accessRole: "OWNER", organizationId });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("applique le taux du jour de paiement, conserve le mois d'emploi, protège le bulletin remis", async () => {
    const { periodId } = await resetDemoPayroll({ organizationId, actorUserId: null, today });
    const employee = await prisma.employee.findFirstOrThrow({ where: { organizationId, firstName: "Manon" } });
    const employeeId = employee.id;
    await prisma.employee.updateMany({ where: { organizationId, id: { not: employeeId } }, data: { deletedAt: today } });
    await prisma.employee_withholding_tax_profiles.updateMany({
      where: { organizationId, employeeId }, data: { validUntil: new Date("2026-12-31") },
    });
    await prisma.employee_withholding_tax_profiles.create({ data: {
      id: randomUUID(), employeeId, organizationId, rate: 0.083, validFrom: new Date("2027-01-01"),
      source: "DGFIP", sourceReference: "123456789", updatedAt: today,
    } });
    const calculate = (date: string) => runPayrollCalculation(periodId, DEMO_RULE.ruleCode, DEMO_RULE.ruleScope, date);
    const where = { organizationId, payrollPeriodId: periodId, employeeId };
    const getSnapshot = async () => (await prisma.payrollCalculation.findFirstOrThrow({ where })).calculationSnapshot;
    const getPeriod = () => prisma.payrollPeriod.findUniqueOrThrow({ where: { id: periodId } });
    expect(await calculate("2026-12-30")).toEqual({ ok: true, count: 1 });
    expect(await getSnapshot()).toMatchObject({ withholdingTax: { rate: 0.05 } });
    expect(await calculate("2027-01-05")).toEqual({ ok: true, count: 1 });
    const frozen = await getSnapshot();
    expect(frozen).toMatchObject({
      inputs: { paymentDate: "2027-01-05" }, withholdingTax: { rate: 0.083 },
      bulletin: { period: { paymentDate: "2027-01-05", year: 2026, month: 12 }, ceiling: { monthly: 4005 } },
    });
    expect(await calculate("2027-02-29")).toHaveProperty("error");
    expect(await getSnapshot()).toEqual(frozen);
    expect(await getPeriod()).toMatchObject({ status: "CALCULATED", paymentDate: new Date("2027-01-05") });
    expect(await closePayrollPeriodAction(periodId, today.toISOString())).toHaveProperty("error");
    expect(await closePayrollPeriodAction(periodId, (await getPeriod()).updatedAt.toISOString())).toEqual({ ok: true });

    const dsn = await prepareDsnP26V01({ organizationId, periodId, testMode: true, fileDate: new Date("2027-01-06") });
    expect(dsn.normVersion).toBe("P26V01");
    expect(dsn.content).toContain("S21.G00.50.001,'05012027'");
    expect(dsn.content).toContain("S21.G00.50.006,'8.30'");
    expect(dsn.content).toContain("S20.G00.05.005,'01122026'");
    const generate = (paymentDate: string) => {
      const form = new FormData();
      form.set("periodId", periodId);
      form.set("paymentDate", paymentDate);
      return generatePayslipsFromLockedSnapshotAction(undefined, form);
    };
    expect(await generate("2026-12-30")).toHaveProperty("error");
    expect(await prisma.payslip.count({ where })).toBe(0);
    expect(await generate("2027-01-05")).toBeUndefined();
    const generated = await prisma.payslip.findFirstOrThrow({ where });
    expect(readPayslipDocument(generated.storageKey!).subarray(0, 5).toString()).toBe("%PDF-");
    await prisma.payslip.update({ where: { id: generated.id }, data: { documentStatus: "PUBLISHED", publishedAt: new Date() } });
    expect(await generate("2027-01-05")).toMatchObject({ error: expect.stringContaining("déjà été remis") });
    const reopen = new FormData();
    reopen.set("periodId", periodId);
    reopen.set("reason", "Correction de la date de paiement");
    expect(await reopenPayrollPeriodAction(undefined, reopen)).toHaveProperty("error");
    expect(await prisma.payslip.findFirstOrThrow({ where })).toMatchObject({
      id: generated.id, storageKey: generated.storageKey, documentStatus: "PUBLISHED",
    });
    expect(await getPeriod()).toMatchObject({ status: "LOCKED", paymentDate: new Date("2027-01-05") });
  }, 60_000);

  it("refuse la remise à zéro de janvier en conservant la démonstration de décembre", async () => {
    const { periodId } = await resetDemoPayroll({ organizationId, actorUserId: null, today });
    await expect(resetDemoPayroll({ organizationId, actorUserId: null, today: new Date("2026-12-31T23:05:00Z") }))
      .rejects.toThrow(/paramètres légaux de 2027/);
    expect(await prisma.payrollPeriod.findUnique({ where: { id: periodId } })).toMatchObject({ year: 2026, month: 12 });
    expect(await prisma.payrollProfile.count({ where: { organizationId } })).toBe(15);
  }, 60_000);

  it("enregistre P27 sans écraser le code APEN nécessaire pour décembre", async () => {
    const form = new FormData();
    form.set("contactName", "Paie Démo");
    form.set("contactEmail", "paie@example.invalid");
    form.set("contactPhone", "0100000000");
    form.set("declaredContactType", "04");
    form.set("dsnYear", "2026");
    expect(await saveDsnOrganizationSettings(undefined, form)).toHaveProperty("error");
    form.set("enterpriseApenCode", "6201Z");
    expect(await saveDsnOrganizationSettings(undefined, form)).toHaveProperty("success");
    form.set("dsnYear", "2027");
    form.delete("enterpriseApenCode");
    form.set("contactName", "Nouvelle équipe");
    expect(await saveDsnOrganizationSettings(undefined, form)).toHaveProperty("success");
    expect(await prisma.dsn_organization_settings.findUnique({ where: { organizationId } })).toMatchObject({
      contactName: "Nouvelle équipe", enterpriseApenCode: "6201Z", defaultTestMode: true,
    });
  });
});
