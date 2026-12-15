import { randomUUID } from "node:crypto";
import { describe, expect, it, beforeAll, afterAll, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { dateKey, asDay, addDays, shiftPreview, validateShift, type Stage } from "@/lib/pilotPlanning";
import { saveWorkspaceTask, completeDashboardTask, reopenWorkspaceTask } from "./actions";
import { scheduleStages } from "./schedule";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({
  getCurrentMembership: auth,
  getCurrentUser: async () => ({ id: (await auth())?.userId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("Planning des parcours", () => {
  it("calcule les journées de Paris aux changements d’heure", () => {
    expect(dateKey(new Date("2026-03-29T22:30:00Z"))).toBe("2026-03-30");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
  });
  it("préserve les délais fixes, les pièces, les étapes closes et les dates manuelles", () => {
    const base: Stage = {
      id: "a",
      label: "Accueil",
      date: "2026-12-30",
      status: "TODO",
      deadlineType: "ORGANIZATIONAL_DEFAULT",
      assigned: null,
      proof: false,
      attached: false,
      updated: "v1",
    };
    const list = [
      base,
      { ...base, id: "b", date: "2027-01-02" },
      { ...base, id: "c", attached: true },
      { ...base, id: "d", deadlineType: "LEGAL_DEADLINE" },
      { ...base, id: "e", status: "DONE" },
      { ...base, id: "f", deadlineType: "USER_DEFINED" },
    ];
    const edits = shiftPreview(list, base, "2027-01-01", true);
    expect(edits.map((e) => e.to)).toEqual(["2027-01-01", "2027-01-04"]);
    expect(shiftPreview(list, base, "2027-01-01", false)).toHaveLength(1);
    expect(validateShift([edits[0], edits[0]], base.date)).toBeTruthy();
    expect(validateShift([{ ...edits[0], to: "2027-02-29" }], base.date)).toBeTruthy();
  });
});

describe.skipIf(!process.env.DATABASE_URL)("Écriture des échéances dans PostgreSQL", () => {
  const organizationId = randomUUID(),
    userId = randomUUID(),
    id = randomUUID(),
    employeeId = randomUUID(),
    event = randomUUID(),
    template = randomUUID();
  const member = { id, userId, organizationId, accessRole: "ADMIN" as const };
  const today = dateKey(new Date()),
    target = addDays(today, 4);
  async function make(field: "open" | "legal" | "done" | "attached" = "open", date = today) {
    const task = await prisma.task.create({
      data: {
        organizationId,
        employeeEventId: event,
        label: "Essai",
        dueDate: asDay(date),
        stepOrder: 1,
        resolutionRole: "RH",
        deadlineType: field === "legal" ? "LEGAL_DEADLINE" : "ORGANIZATIONAL_DEFAULT",
        status: field === "done" ? "DONE" : "TODO",
      },
    });
    if (field === "attached")
      await prisma.attachment.create({
        data: { organizationId, taskId: task.id, storageKey: randomUUID(), mimeType: "application/pdf", sizeBytes: 42 },
      });
    return { id: task.id, updated: task.updatedAt.toISOString(), from: date, to: target };
  }
  beforeAll(async () => {
    await prisma.organization.create({ data: { id: organizationId, name: "Planning de test" } });
    await prisma.user.create({ data: { id: userId, email: userId + "@example.invalid" } });
    await prisma.membership.create({ data: member });
    await prisma.employee.create({
      data: { id: employeeId, organizationId, firstName: "Planning", lastName: "Test", hireDate: asDay(today) },
    });
    await prisma.eventTemplate.create({ data: { id: template, key: template, label: "Test" } });
    await prisma.employeeEvent.create({
      data: { id: event, employeeId, organizationId, eventTemplateId: template, triggerDate: asDay(today) },
    });
    auth.mockResolvedValue(member);
  });
  it("crée, affecte, termine et rouvre une étape en conservant la trace des opérations", async () => {
    const form = new FormData();
    form.set("label", "Préparer les accès");
    form.set("event", event);
    form.set("dueDate", target);
    form.set("assignedMembershipId", id);
    expect(await saveWorkspaceTask(undefined, form)).toEqual({ ok: true, day: target });
    const task = await prisma.task.findFirstOrThrow({
      where: { organizationId, employeeEventId: event, label: "Préparer les accès" },
    });
    expect(task.assignedMembershipId).toBe(id);
    expect(task.dueDate).toEqual(asDay(target));
    form.set("task", task.id);
    expect(await saveWorkspaceTask(undefined, form)).toEqual({ ok: true });
    expect(await completeDashboardTask(task.id, undefined, form)).toBeUndefined();
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("DONE");
    expect(await reopenWorkspaceTask(task.id)).toEqual({ ok: true });
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("TODO");
    expect((await reopenWorkspaceTask(task.id)).error).toBeTruthy();
    expect(
      await prisma.auditLog.count({ where: { organizationId, entityId: task.id, action: "task.status_updated" } }),
    ).toBe(2);
  });
  it("refuse l’ajout sans droits et l’affectation à un responsable extérieur", async () => {
    const form = new FormData();
    form.set("label", "Étape refusée");
    form.set("event", event);
    form.set("dueDate", target);
    form.set("assignedMembershipId", id);
    auth.mockResolvedValueOnce({ ...member, accessRole: "MEMBER" });
    expect((await saveWorkspaceTask(undefined, form))?.ok).toBe(false);
    form.set("assignedMembershipId", randomUUID());
    expect((await saveWorkspaceTask(undefined, form))?.ok).toBe(false);
    expect(await prisma.task.count({ where: { organizationId, label: "Étape refusée" } })).toBe(0);
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { organizationId } });
    await prisma.employeeEvent.deleteMany({ where: { organizationId } });
    await prisma.eventTemplate.deleteMany({ where: { id: template } });
    await prisma.employee.deleteMany({ where: { organizationId } });
    await prisma.membership.deleteMany({ where: { organizationId } });
    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  });
  it("refuse un droit insuffisant, une autre organisation et un autre parcours", async () => {
    const edit = await make();
    auth
      .mockResolvedValueOnce({ ...member, accessRole: "MEMBER" })
      .mockResolvedValueOnce({ ...member, organizationId: randomUUID() });
    for (const key of [event, event, randomUUID()]) expect(await scheduleStages(key, [edit])).toHaveProperty("error");
  });
  it.each(["done", "legal", "attached"] as const)(
    "annule tout le lot si une étape est protégée (%s)",
    async (field) => {
      const first = await make(),
        second = await make(field);
      expect(await scheduleStages(event, [first, second])).toHaveProperty("error");
      expect((await prisma.task.findUniqueOrThrow({ where: { id: first.id } })).dueDate).toEqual(asDay(today));
    },
  );
  it("n’écrase pas une modification concurrente et vérifie l’annulation par son journal", async () => {
    const edit = await make("open", addDays(today, -3));
    const result = await scheduleStages(event, [edit]);
    if ("error" in result) throw new Error(result.error);
    expect(await scheduleStages(event, [edit])).toHaveProperty("error");
    const inverse = { ...result.changes[0], from: target, to: edit.from };
    expect(await scheduleStages(event, [inverse])).toHaveProperty("error");
    expect(await scheduleStages(event, [inverse], randomUUID())).toHaveProperty("error");
    expect(await scheduleStages(event, [inverse], result.receipt)).toHaveProperty("changes");
    expect((await prisma.task.findUniqueOrThrow({ where: { id: edit.id } })).dueDate).toEqual(asDay(edit.from));
    expect((await prisma.employeeEvent.findUniqueOrThrow({ where: { id: event } })).triggerDate).toEqual(asDay(today));
  });
  it("refuse les salariés archivés", async () => {
    const edit = await make();
    await prisma.employee.update({ where: { id: employeeId }, data: { deletedAt: new Date() } });
    expect(await scheduleStages(event, [edit])).toHaveProperty("error");
  });
});
