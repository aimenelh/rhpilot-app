import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authState } from "@/test/mockAuth";
import { prisma } from "@/lib/prisma";
import { validateAbsenceInTransaction } from "@/lib/absences/validation";
import { csv, headers, type Worksheet } from "@/lib/cabinet/format";
import { roster } from "@/lib/cabinet/register";
import { sheet } from "@/lib/cabinet/worksheet";
import { leaveView } from "@/lib/cabinet/leave-server";
import { estimateOwnLeave, estimateRequestedLeave } from "@/app/espace/leaveEstimate";
import { importEmployeesCsv } from "../employees/importActions";
import { POST } from "@/app/api/organizations/route";
import { cabinetAction } from "./actions";

vi.mock("@/lib/organization-registry-sync", () => ({ syncOrganizationFromRegistry: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }) }));
const month = "2026-12",
  destination = "Atelier Sud";
async function fixture(accessRole: "OWNER" | "MEMBER" = "OWNER") {
  const authProviderId = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: authProviderId + "@example.invalid",
      authProviderId,
      firstName: "Marie",
      lastName: "Bonnet",
    },
  });
  const org = await prisma.organization.create({ data: { name: "Atelier test" } });
  const ctx = { organizationId: org.id, userId: user.id, payroll: false };
  await prisma.membership.create({ data: { organizationId: org.id, userId: user.id, accessRole } });
  const person = () =>
    prisma.employee.create({
      data: {
        organizationId: org.id,
        firstName: "Camille",
        lastName: "Roy",
        hireDate: new Date("2025-01-01"),
      },
    });
  const a = await person(),
    b = await person();
  return { ctx, a: a.id, b: b.id, authProviderId };
}
async function ok(cmd: Parameters<typeof cabinetAction>[0]) {
  const result = await cabinetAction(cmd);
  if ("error" in result) throw new Error(result.error);
  return result;
}
const file = (organizationId: string, value = "11,5") =>
  csv([
    headers,
    [organizationId, "P01", "CP", "2026-11-30", "OUVRES", value, "2,5", "12345"],
    [organizationId, "P02", "CP", "2026-11-30", "OUVRABLES", "8", "", ""],
  ]);
const link = (employeeId: string, reference: string, updated = "", weekdays = "12345") => ({
  kind: "link" as const,
  employeeId,
  reference,
  weekdays,
  updated,
});
const prepare = (data: Worksheet) => ({
  kind: "prepare" as const,
  month,
  revision: data.revision,
  reviewed: true,
  destination,
  previous: data.history[0]?.version ?? 0,
});

describe.skipIf(!process.env.DATABASE_URL)("Parcours cabinet sur PostgreSQL", () => {
  let ctx: Awaited<ReturnType<typeof fixture>>["ctx"], a: string, b: string;
  const current = () => sheet(prisma, ctx, month);
  const request = (employeeId: string) =>
    prisma.absence.create({
      data: {
        id: randomUUID(),
        organizationId: ctx.organizationId,
        employeeId,
        type: "PAID_LEAVE",
        status: "TO_VALIDATE",
        startDate: new Date("2026-12-18"),
        endDate: new Date("2026-12-21"),
        justificationRequired: false,
      },
    });
  const save = async (employeeId: string, code: string, amount: string, id?: string) =>
    ok({ kind: "save", month, revision: (await current()).revision, employeeId, code, amount, id });
  const apply = async (raw = file(ctx.organizationId)) => {
    const { preview } = await ok({ kind: "review", raw });
    expect(preview?.errors).toEqual([]);
    await ok({ kind: "import", raw, revision: preview!.revision });
    return preview!;
  };
  beforeEach(async () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1"].includes(db.hostname) || !/(test|ci)/.test(db.pathname))
      throw new Error("Base locale de test requise");
    vi.stubEnv("PAYROLL_ENABLED_FOR_ALL", "false");
    vi.stubEnv("PAYROLL_PREVIEW_ORGANIZATIONS", "");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
    const result = await fixture();
    ({ ctx, a, b } = result);
    authState.userId = result.authProviderId;
    await ok(link(a, "p01"));
    await ok(link(b, "P02"));
  });
  afterEach(() => {
    authState.userId = null;
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  it("enregistre le choix du cabinet lors de la création sans ouvrir le moteur de paie", async () => {
    const login = randomUUID();
    await prisma.user.create({ data: { email: login + "@example.invalid", authProviderId: login } });
    authState.userId = login;
    const response = await POST(
      new Request("http://localhost/api/organizations", {
        method: "POST",
        body: JSON.stringify({
          name: "L'atelier des tests",
          siret: "12002701600563",
          payrollProvider: "CABINET",
        }),
      }),
    );
    expect(response.status).toBe(201);
    const { organization } = await response.json();
    expect(
      await prisma.auditLog.findFirst({
        where: { organizationId: organization.id, action: "organization.created" },
      }),
    ).toMatchObject({ metadata: { payrollProvider: "CABINET" } });
    expect(await prisma.payrollPeriod.count({ where: { organizationId: organization.id } })).toBe(0);
  });
  it("prévisualise l'équipe, conserve le matricule et écarte uniquement les lignes invalides", async () => {
    const data = new FormData();
    const employees = [
      "prenom,nom,date_embauche,matricule_cabinet,autre",
      "Julie,Martin,2025-03-03,P03,texte",
      "Jean,Jean,2025-02-31,P04,",
    ].join("\n");
    const send = () => importEmployeesCsv(undefined, data);
    data.set("csvText", employees);
    const review = await send();
    expect(review?.preview).toMatchObject({
      rejected: [3],
      ignored: ["autre"],
      names: [{ name: "Julie Martin", reference: "P03" }],
    });
    expect(await roster(prisma, ctx.organizationId)).toHaveLength(2);
    data.set("revision", review!.preview!.revision);
    data.set("csvText", employees.replace("P03", "P01"));
    expect((await send())?.error).toMatch(/doublon/i);
    data.set("csvText", employees.replace("P03", "P05"));
    expect((await send())?.success).toBeUndefined();
    data.set("csvText", employees);
    expect((await send())?.success).toContain("1 salarié importé");
    expect((await roster(prisma, ctx.organizationId)).find((p) => p.name === "Julie Martin")?.reference).toBe(
      "P03",
    );
    expect((await send())?.error).toMatch(/doublon/i);
  });
  it("valide tout le relevé avant écriture et ne réimporte pas les lignes identiques", async () => {
    const { organizationId } = ctx;
    const raw = file(organizationId).replace("P02", "P03");
    const { preview } = await ok({ kind: "review", raw });
    expect(preview?.errors).toHaveLength(1);
    expect(await cabinetAction({ kind: "import", raw, revision: preview!.revision })).toHaveProperty("error");
    const count = () => prisma.cabinetBalance.count({ where: { organizationId } });
    expect(await count()).toBe(0);
    expect((await apply()).values).toHaveLength(2);
    expect((await apply()).unchanged).toBe(2);
    expect(await count()).toBe(2);
    const other = file(organizationId, "12");
    const check = (await ok({ kind: "review", raw: other })).preview!;
    await apply(file(organizationId, "10"));
    expect(await cabinetAction({ kind: "import", raw: other, revision: check.revision })).toHaveProperty(
      "error",
    );
    expect(await count()).toBe(3);
    expect((await leaveView(organizationId, a)).reference?.remaining).toBe(10);
    expect((await leaveView(organizationId, b)).reference?.remaining).toBe(8);
    const p = (await roster(prisma, organizationId)).find((p) => p.id === b)!;
    expect(await cabinetAction(link(b, "p01", p.updated))).toHaveProperty("error");
    expect(await cabinetAction(link(b, "p03", "obsolète"))).toHaveProperty("error");
  });
  it("réconcilie la demande, la décision, le portail et le fichier du mois sans période de paie", async () => {
    await apply();
    const { organizationId, userId } = ctx;
    const employeeLogin = randomUUID();
    const user = await prisma.user.create({
      data: { email: employeeLogin + "@example.invalid", authProviderId: employeeLogin },
    });
    await prisma.employee_accounts.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        employeeId: a,
        organizationId,
        email: user.email,
        activatedAt: new Date(),
      },
    });
    const admin = authState.userId;
    authState.userId = employeeLogin;
    const mine = await estimateOwnLeave("2026-12-18", "2026-12-21");
    expect(mine).toMatchObject({
      available: 11.5,
      estimate: { requested: 2, back: "2026-12-22", after: 9.5 },
    });
    expect(mine).not.toHaveProperty("rows");
    expect(await estimateOwnLeave("2026-12-33", "2026-12-31")).toBeNull();
    const { id } = await request(a);
    expect(await estimateRequestedLeave(id)).toBeNull();
    authState.userId = admin;
    expect(await estimateRequestedLeave(id)).toEqual(mine);
    expect(await leaveView(organizationId, a)).toMatchObject({ pending: 2, confirmed: 0, available: 9.5 });
    expect(await current()).toMatchObject({ pending: 1, rows: [] });
    await prisma.$transaction((tx) =>
      validateAbsenceInTransaction(tx, { organizationId, absenceId: id, actorUserId: userId }),
    );
    expect(await leaveView(organizationId, a)).toMatchObject({ pending: 0, confirmed: 2, available: 9.5 });
    expect(await current()).toMatchObject({
      pending: 0,
      issues: [],
      rows: [{ reference: "P01", amount: 2, unit: "jours ouvrés", source: "Congés" }],
    });
    expect(
      (
        await prisma.auditLog.findFirstOrThrow({
          where: { organizationId, entityId: id, action: "absence.validated" },
        })
      ).metadata,
    ).toMatchObject({ leave: { counted: 2, back: "2026-12-22", source: "CABINET" } });
    expect(await prisma.payrollPeriod.count({ where: { organizationId } })).toBe(0);
  });
  it("préserve les remises et le fichier original lors des corrections et des retraits", async () => {
    const id = (await save(a, "ACTIVITY_BONUS", "120,50")).id!;
    const hours = (await save(b, "OVERTIME_25", "2")).id!;
    const first = await current();
    expect(await cabinetAction({ ...prepare(first), reviewed: false })).toHaveProperty("error");
    const batch = (await ok(prepare(first))).id!;
    expect((await ok(prepare(first))).id).toBe(batch);
    expect(await cabinetAction({ kind: "sent", month, id: batch })).toHaveProperty("error");
    const download = () => ok({ kind: "download", month, id: batch });
    const copy = await download();
    expect(copy.csv).toContain('"120,5"');
    expect(copy.csv).toContain("P02");
    expect((await current()).history).toMatchObject([
      { version: 1, stage: "DOWNLOAD", actor: "Marie Bonnet", count: 2 },
    ]);
    expect(await cabinetAction({ kind: "checked", month, id: batch })).toHaveProperty("error");
    await ok({ kind: "sent", month, id: batch });
    await ok({ kind: "checked", month, id: batch });
    await request(a);
    expect((await ok(prepare(await current()))).id).toBe(batch);
    await save(a, "ACTIVITY_BONUS", "150", id);
    expect(await cabinetAction(prepare(first))).toHaveProperty("error");
    await ok({ kind: "remove", month, id: hours, revision: (await current()).revision });
    await save(a, "OVERTIME_25", "3");
    const next = await current();
    expect(next.base).toBe(1);
    expect(next.changes).toHaveLength(3);
    expect(next.changes.find((r) => r.before?.sourceId === id)).toMatchObject({
      before: { amount: 120.5 },
      after: { amount: 150 },
    });
    expect(next.changes.some((r) => !r.before && r.after?.amount === 3)).toBe(true);
    expect(next.changes.some((r) => !r.after && r.before?.sourceId === hours)).toBe(true);
    const v2 = (await ok(prepare(next))).id!;
    expect(v2).not.toBe(batch);
    expect(await download()).toEqual(copy);
    expect((await current()).history).toMatchObject([
      { version: 2, stage: "READY" },
      { version: 1, stage: "CHECKED" },
    ]);
    await ok({ kind: "download", month, id: v2 });
    await save(a, "ACTIVITY_BONUS", "155", id);
    expect(await cabinetAction({ kind: "sent", month, id: v2 })).toHaveProperty("error");
  });
  it("refuse les accès hors dossier, les rôles non habilités et les fichiers altérés", async () => {
    await save(a, "ACTIVITY_BONUS", "90");
    const id = (await ok(prepare(await current()))).id!;
    const absence = await request(a);
    const read = () => cabinetAction({ kind: "download", month, id });
    const admin = authState.userId;
    for (const role of ["OWNER", "MEMBER"] as const) {
      authState.userId = (await fixture(role)).authProviderId;
      expect(await read()).toHaveProperty("error");
      expect(await cabinetAction(link(a, "99"))).toHaveProperty("error");
      expect(await estimateRequestedLeave(absence.id)).toBeNull();
    }
    authState.userId = null;
    expect(await read()).toHaveProperty("error");
    authState.userId = admin;
    await prisma.cabinetBatch.update({ where: { id }, data: { payload: [] } });
    expect(await read()).toMatchObject({ error: expect.stringContaining("original") });
  });
  it("respecte les droits de paie et la priorité du bulletin clôturé à date égale", async () => {
    await apply();
    const { organizationId } = ctx;
    const pay = await prisma.payrollPeriod.create({
      data: { id: randomUUID(), organizationId, month: 11, year: 2026, status: "LOCKED" },
    });
    await prisma.payrollCalculation.create({
      data: {
        id: randomUUID(),
        organizationId,
        employeeId: a,
        payrollPeriodId: pay.id,
        ruleSetVersion: "test",
        grossAmount: 1234,
        netBeforeTax: 1000,
        netPaid: 990,
        calculationSnapshot: {
          calculationSource: { engine: "RHPILOT_BULLETIN" },
          bulletin: {
            totals: {},
            yearToDate: {},
            paidLeave: {
              balancesAfter: { previousAcquired: 25, previousTaken: 5, currentAcquired: 6, currentTaken: 1 },
            },
          },
        },
      },
    });
    expect((await leaveView(organizationId, a)).reference).toMatchObject({
      source: "BULLETIN",
      remaining: 20,
      accruing: 5,
    });
    await apply(file(organizationId).replaceAll("2026-11-30", "2026-12-15"));
    expect((await leaveView(organizationId, a)).reference).toMatchObject({
      source: "CABINET",
      remaining: 11.5,
    });
    const dec = await prisma.payrollPeriod.create({
      data: { id: randomUUID(), organizationId, month: 12, year: 2026, status: "LOCKED" },
    });
    await prisma.payrollVariable.create({
      data: {
        id: randomUUID(),
        organizationId,
        employeeId: a,
        payrollPeriodId: dec.id,
        code: "ACTIVITY_BONUS",
        label: "Prime",
        amount: 42,
      },
    });
    expect((await current()).rows).toEqual([]);
    ctx.payroll = true;
    vi.stubEnv("PAYROLL_PREVIEW_ORGANIZATIONS", organizationId);
    const data = await current();
    expect(data.rows).toMatchObject([{ source: "Paie", amount: 42 }]);
    const id = (await ok(prepare(data))).id!;
    ctx.payroll = false;
    vi.stubEnv("PAYROLL_PREVIEW_ORGANIZATIONS", "");
    expect((await current()).history).toHaveLength(0);
    expect(await cabinetAction({ kind: "download", month, id })).toHaveProperty("error");
  });
});
