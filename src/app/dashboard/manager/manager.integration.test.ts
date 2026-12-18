import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { authState } from "@/test/mockAuth";
import { emptyLeaveRuleSpec } from "@/lib/hr-rules/spec";
import { cancelAbsenceRequest, requestAbsence } from "@/app/espace/actions";
import { activateRule } from "../regles/actions";
import { rejectAbsence, validateAbsence } from "../absences/actions";
import { changeGrant, decideLeave } from "./actions";
import { loadWorkspace } from "./data";

const context = vi.hoisted(() => ({ employee: false }));
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (key: string) => (key === "rhpilot_auth_context" && context.employee ? { value: "employee" } : undefined),
  }),
}));
vi.mock("@/lib/email", async (original) => ({
  ...(await original<typeof import("@/lib/email")>()),
  sendEmail: vi.fn(async () => {}),
}));

async function fixture() {
  const organizationId = randomUUID(),
    other = randomUUID();
  await prisma.organization.createMany({ data: [organizationId, other].map((id) => ({ id, name: "Équipe test" })) });
  async function user() {
    const id = randomUUID();
    return prisma.user.create({
      data: { id, authProviderId: id, email: id + "@example.invalid", firstName: "Sara", lastName: "Roux" },
    });
  }
  async function membership(org: string, accessRole: "MEMBER" | "OWNER") {
    return prisma.membership.create({
      data: { organizationId: org, userId: (await user()).id, accessRole, notificationFrequency: "OFF" },
    });
  }
  const owner = await membership(organizationId, "OWNER"),
    manager = await membership(organizationId, "MEMBER"),
    otherManager = await membership(other, "MEMBER"),
    employee = await user();
  const report = async (firstName: string, managerMembershipId: string | null = manager.id, org = organizationId) =>
    prisma.employee.create({
      data: { organizationId: org, firstName, lastName: "Roy", managerMembershipId, hireDate: new Date("2024-01-01") },
    });
  const a = await report("Lucie"),
    b = await report("Julie"),
    outside = await report("Malik", null);
  await prisma.employee_accounts.create({
    data: {
      id: randomUUID(),
      organizationId,
      userId: employee.id,
      email: employee.email,
      employeeId: a.id,
      activatedAt: new Date(),
    },
  });
  const submit = async (type = "PAID_LEAVE", date = "2026-12-21") => {
    authState.userId = employee.id;
    const form = new FormData();
    form.set("type", type);
    form.set("startDate", date);
    form.set("notes", "information confidentielle");
    expect(await requestAbsence(undefined, form)).toHaveProperty("success");
    return prisma.absence.findFirstOrThrow({ where: { organizationId, employeeId: a.id, startDate: new Date(date) } });
  };
  const grantCommand = {
    op: "save" as const,
    member: manager.id,
    revision: "",
    from: "2026-12-18",
    until: "2026-12-19",
  };
  async function grant() {
    authState.userId = owner.userId;
    expect(await changeGrant(grantCommand)).toHaveProperty("success");
    return (await prisma.leaveDelegation.findFirstOrThrow({ where: { organizationId } })).revision;
  }
  const view = async () => {
    authState.userId = manager.userId;
    const data = await loadWorkspace(manager);
    if (data?.view !== "team") throw Error("Équipe absente");
    return data;
  };
  return {
    owner,
    manager,
    employee,
    a,
    b,
    outside,
    organizationId,
    other,
    otherManager,
    grant,
    grantCommand,
    view,
    submit,
    report,
  };
}
describe.skipIf(!process.env.DATABASE_URL)("Congés délégués", () => {
  let f: Awaited<ReturnType<typeof fixture>>;
  beforeEach(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || !/(test|ci)/.test(url.pathname))
      throw Error("Base locale de test requise");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
    f = await fixture();
  });
  afterEach(async () => {
    authState.userId = null;
    context.employee = false;
    vi.useRealTimers();
    if (!f) return;
    const ids = [f.organizationId, f.other],
      where = { organizationId: { in: ids } };
    await prisma.auditLog.deleteMany({ where });
    await prisma.hr_rules.deleteMany({ where });
    await prisma.absence.deleteMany({ where });
    await prisma.employee_accounts.deleteMany({ where });
    await prisma.employee.deleteMany({ where });
    await prisma.membership.deleteMany({ where });
    await prisma.user.deleteMany({
      where: { id: { in: [f.owner.userId, f.manager.userId, f.otherManager.userId, f.employee.id] } },
    });
    await prisma.organization.deleteMany({ where: { id: { in: ids } } });
  });
  it("part sans délégation et ferme l’accès aux membres, autres entreprises et sessions salarié", async () => {
    await f.submit();
    const team = await f.view();
    expect(team.grant).toBeNull();
    expect(team.requests).toEqual([]);
    expect(team.staff.map((p) => p.id).sort()).toEqual([f.a.id, f.b.id].sort());
    expect(await changeGrant(f.grantCommand)).toHaveProperty("error");
    authState.userId = f.owner.userId;
    expect(await changeGrant({ ...f.grantCommand, member: f.otherManager.id })).toHaveProperty("error");
    expect(await changeGrant({ ...f.grantCommand, until: "2026-12-17" })).toHaveProperty("error");
    context.employee = true;
    expect(await changeGrant(f.grantCommand)).toHaveProperty("error");
    expect(await prisma.leaveDelegation.count({ where: { organizationId: f.organizationId } })).toBe(0);
  });
  it("limite les demandes à celles des salariés directs et écarte les notes, pièces, règles RH et demandes personnelles", async () => {
    const revision = await f.grant();
    const q = await f.submit();
    const file = await f.submit("RTT", "2026-12-22");
    await prisma.absenceJustification.create({
      data: { id: randomUUID(), absenceId: file.id, status: "RECEIVED", fileName: "dossier.pdf" },
    });
    await f.submit("UNPAID_LEAVE", "2026-12-23");
    const other = await f.submit("RTT", "2026-12-24");
    await prisma.absence.update({ where: { id: other.id }, data: { employeeId: f.outside.id } });
    const team = await f.view();
    expect(team.requests.map((r) => r.id)).toEqual([q.id]);
    expect(JSON.stringify(team)).not.toMatch(/information confidentielle|dossier.pdf|@example|notes|contractType/);
    for (const a of [other, file])
      expect(
        await decideLeave({ id: a.id, op: "approve", version: a.updatedAt.toISOString(), revision }),
      ).toHaveProperty("error");
    authState.userId = f.owner.userId;
    expect(
      await activateRule({
        title: "Organisation des congés",
        sourceText: "",
        spec: emptyLeaveRuleSpec(),
        mode: "PROPOSE",
        effectiveFrom: "2026-12-18",
      }),
    ).toHaveProperty("success");
    expect((await f.view()).requests).toEqual([]);
    const r = await f.submit("RTT", "2026-12-28");
    await prisma.employee_accounts.updateMany({ where: { employeeId: f.a.id }, data: { userId: f.manager.userId } });
    expect((await f.view()).requests).toEqual([]);
    expect(await decideLeave({ id: r.id, op: "approve", revision, version: r.updatedAt.toISOString() })).toHaveProperty(
      "error",
    );
  });
  it("valide avec la chaîne de paie, signale le chevauchement et empêche un refus RH ou une annulation tardive", async () => {
    const revision = await f.grant(),
      q = await f.submit();
    await prisma.absence.create({
      data: {
        organizationId: f.organizationId,
        id: randomUUID(),
        type: "RTT",
        status: "VALIDATED",
        employeeId: f.b.id,
        startDate: q.startDate,
        endDate: q.endDate,
      },
    });
    const [item] = (await f.view()).requests;
    expect(item.overlap).toBe(1);
    const cmd = { id: q.id, revision, op: "approve" as const, version: item.version };
    expect(await decideLeave(cmd)).toHaveProperty("success");
    expect(await decideLeave(cmd)).toHaveProperty("error");
    expect((await f.view()).requests).toHaveLength(0);
    authState.userId = f.owner.userId;
    expect(await rejectAbsence(q.id, "Trop tard", item.version)).toHaveProperty("error");
    authState.userId = f.employee.id;
    expect(await cancelAbsenceRequest(q.id)).toHaveProperty("error");
    expect(await prisma.absence.findUnique({ where: { id: q.id } })).toMatchObject({
      status: "VALIDATED",
      payrollImpactStatus: "READY",
      validatedByUserId: f.manager.userId,
    });
    expect(await prisma.auditLog.findFirst({ where: { entityId: q.id, action: "absence.validated" } })).toMatchObject({
      actorUserId: f.manager.userId,
      metadata: { by: "manager", delegation: revision },
    });
  });
  it("refuse avec un motif visible, sans validation RH concurrente", async () => {
    const revision = await f.grant(),
      q = await f.submit("RTT");
    const [r] = (await f.view()).requests;
    const cmd = { id: q.id, revision, op: "reject" as const, version: r.version };
    expect(await decideLeave({ ...cmd, reason: " " })).toHaveProperty("error");
    expect(await decideLeave({ ...cmd, reason: "Présence indispensable." })).toHaveProperty("success");
    authState.userId = f.owner.userId;
    expect(await validateAbsence(q.id, r.version)).toHaveProperty("error");
    expect(await prisma.absence.findUnique({ where: { id: q.id } })).toMatchObject({
      status: "REJECTED",
      rejectedReason: "Présence indispensable.",
      validatedByUserId: f.manager.userId,
    });
  });
  it("contrôle le rattachement, les dates de Paris, la révision et le retrait immédiat", async () => {
    const revision = await f.grant(),
      q = await f.submit();
    const [item] = (await f.view()).requests;
    const cmd = { id: q.id, revision, op: "approve" as const, version: item.version };
    vi.setSystemTime(new Date("2026-12-17T22:59:59Z"));
    expect((await f.view()).grant).toBeNull();
    vi.setSystemTime(new Date("2026-12-19T22:59:59Z"));
    expect((await f.view()).grant).toBeTruthy();
    vi.setSystemTime(new Date("2026-12-19T23:00:00Z"));
    expect(await decideLeave(cmd)).toHaveProperty("error");
    vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
    await prisma.employee.update({ where: { id: f.a.id }, data: { managerMembershipId: null } });
    expect(await decideLeave(cmd)).toHaveProperty("error");
    await prisma.employee.update({ where: { id: f.a.id }, data: { managerMembershipId: f.manager.id } });
    authState.userId = f.owner.userId;
    expect(await changeGrant({ ...f.grantCommand, revision, until: "2026-12-24" })).toHaveProperty("success");
    expect(await changeGrant({ op: "revoke", member: f.manager.id, revision })).toHaveProperty("error");
    const updated = (await f.view()).grant!;
    expect(await decideLeave(cmd)).toHaveProperty("error");
    authState.userId = f.owner.userId;
    expect(await changeGrant({ op: "revoke", member: f.manager.id, revision: updated.revision })).toHaveProperty(
      "success",
    );
    authState.userId = f.manager.userId;
    expect(await decideLeave({ ...cmd, revision: updated.revision })).toHaveProperty("error");
  });
  it("ne réactive pas les anciennes autorisations après un départ ou une promotion", async () => {
    await f.grant();
    const where = { id: f.manager.id };
    await prisma.membership.update({ where, data: { deletedAt: new Date() } });
    await prisma.membership.update({ where, data: { deletedAt: null } });
    expect((await f.view()).grant).toBeNull();
    await f.grant();
    await prisma.membership.update({ where, data: { accessRole: "ADMIN" } });
    await prisma.membership.update({ where, data: { accessRole: "MEMBER" } });
    expect((await f.view()).grant).toBeNull();
  });
  it("bloque une demande modifiée depuis sa lecture et une action depuis le portail salarié", async () => {
    const revision = await f.grant();
    const q = await f.submit();
    const [item] = (await f.view()).requests;
    const cmd = { id: q.id, revision, op: "approve" as const, version: item.version };
    context.employee = true;
    expect(await decideLeave(cmd)).toHaveProperty("error");
    context.employee = false;
    await prisma.absence.update({
      where: { id: q.id },
      data: { endDate: new Date("2026-12-22"), updatedAt: new Date(q.updatedAt.getTime() + 2000) },
    });
    expect(await decideLeave(cmd)).toHaveProperty("error");
    expect((await prisma.absence.findUnique({ where: { id: q.id } }))?.status).toBe("TO_VALIDATE");
  });
  it("n’enregistre qu’une seule décision quand deux onglets confirment en même temps", async () => {
    const revision = await f.grant();
    const q = await f.submit();
    const [r] = (await f.view()).requests;
    const cmd = { id: q.id, version: r.version, revision };
    const results = await Promise.all([
      decideLeave({ ...cmd, op: "approve" }),
      decideLeave({ ...cmd, op: "reject", reason: "Indisponibilité" }),
    ]);
    expect(results.filter((x) => "success" in x)).toHaveLength(1);
    expect(
      await prisma.auditLog.count({
        where: { entityId: q.id, action: { in: ["absence.validated", "absence.rejected"] } },
      }),
    ).toBe(1);
  });
});
