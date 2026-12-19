import { randomUUID } from "node:crypto";
import { describe, it, beforeEach, afterEach, vi, expect } from "vitest";
import { authState } from "@/test/mockAuth";
import { prisma } from "@/lib/prisma";
import { createEmployee } from "../../employees/actions";
import { changeSites } from "./actions";
import { siteWorkspace } from "./data";
import { siteCalendar } from "@/lib/workSitesData";
import { atSite, locationOn, NO_SITE } from "@/lib/workSites";
import { saveCompanySection } from "../../settings/organizationActions";
import { loadWorkspace } from "../../manager/data";
import { dateKey, addDays } from "@/lib/pilotPlanning";

const context = vi.hoisted(() => ({ employee: false }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => (context.employee ? { value: "employee" } : undefined) }),
}));
const today = dateKey(new Date()),
  tomorrow = addDays(today, 1);
function form(data: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
}
const command = {
  op: "save" as const,
  name: "Montpellier Centre",
  address: "",
  postcode: "34000",
  city: "Montpellier",
  siret: "",
};
async function fixture() {
  const organizationId = randomUUID(),
    other = randomUUID(),
    owner = randomUUID(),
    user = randomUUID();
  await prisma.organization.createMany({
    data: [organizationId, other].map((id) => ({
      id,
      name: "Entreprise test",
      healthPlanMonthlyAmount: 47,
      atmpRate: 1.75,
      transportEmployerShare: 0.65,
      payrollAddress: "1 rue du test",
      siret: "12002701600563",
    })),
  });
  await prisma.user.createMany({
    data: [owner, user].map((id) => ({ id, authProviderId: id, email: id + "@example.invalid" })),
  });
  await prisma.membership.create({
    data: { organizationId, userId: owner, accessRole: "OWNER", functionalRole: "RH" },
  });
  const manager = await prisma.membership.create({ data: { organizationId, userId: user, accessRole: "MEMBER" } });
  const [a, b, c] = await Promise.all(
    [organizationId, organizationId, other].map((org, i) =>
      prisma.employee.create({
        data: {
          organizationId: org,
          firstName: ["Lina", "Max", "Julie"][i],
          lastName: "Test",
          hireDate: new Date("2024-01-01"),
          managerMembershipId: i === 0 ? manager.id : null,
        },
      }),
    ),
  );
  authState.userId = owner;
  const newSite = async (name: string) => {
    const result = await changeSites({ ...command, name });
    expect(result.error).toBeUndefined();
    return result.id!;
  };
  const sites = async () => (await siteWorkspace(organizationId))!;
  const people = async () => (await sites()).staff.map(({ id, stamp }) => ({ id, stamp }));
  const move = async (siteId: string | null, date = today, staff?: { id: string; stamp: string }[]) =>
    changeSites({ op: "assign", people: staff ?? (await people()), siteId, date });
  const org = () => prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const save = async (section: string, data: Record<string, string>) =>
    saveCompanySection(
      section,
      (section === "role"
        ? await prisma.membership.findFirstOrThrow({ where: { organizationId, userId: authState.userId! } })
        : await org()
      ).updatedAt.toISOString(),
      form(data),
    );
  return { organizationId, other, user, owner, a, b, c, manager, sites, newSite, people, move, org, save };
}
describe.skipIf(!process.env.DATABASE_URL)("Établissements et réglages par rubrique", () => {
  let f: Awaited<ReturnType<typeof fixture>>;
  beforeEach(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || !/(test|ci)/.test(url.pathname))
      throw Error("Base locale de test requise");
    f = await fixture();
  });
  afterEach(async () => {
    authState.userId = null;
    context.employee = false;
    if (!f) return;
    const ids = [f.organizationId, f.other],
      where = { organizationId: { in: ids } };
    await prisma.auditLog.deleteMany({ where });
    await prisma.payrollProfile.deleteMany({ where });
    await prisma.employee.deleteMany({ where });
    await prisma.membership.deleteMany({ where });
    await prisma.organization.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: [f.owner, f.user] } } });
  });
  it("crée un site, rejette les doublons et préserve le SIRET employeur", async () => {
    const id = await f.newSite("Écusson");
    expect(await changeSites({ ...command, name: "  ecusson " })).toHaveProperty("error");
    expect(await changeSites({ ...command, siret: "73282932000074" })).toHaveProperty("error");
    expect(await changeSites({ ...command, postcode: "34" })).toHaveProperty("error");
    expect((await f.org()).siret).toBe("12002701600563");
    expect((await f.sites()).sites[0].id).toBe(id);
  });
  it("affecte en groupe et conserve l’historique avant et après un transfert", async () => {
    const x = await f.newSite("Centre"),
      y = await f.newSite("Nord");
    const none = await f.people();
    expect(await f.move(x)).toHaveProperty("success");
    expect(await f.move(y, tomorrow, none)).toHaveProperty("error");
    const first = (await f.people()).filter((p) => p.id === f.a.id);
    expect(await f.move(y, tomorrow, first)).toHaveProperty("success");
    const { history } = await siteCalendar(f.organizationId);
    expect(atSite(history[f.a.id], today, x)).toBe(true);
    expect(atSite(history[f.a.id], tomorrow, x)).toBe(false);
    expect(locationOn(history[f.a.id], tomorrow)).toBe(y);
    expect(locationOn(history[f.b.id], tomorrow)).toBe(x);
    expect(locationOn(history[f.b.id], addDays(today, -1))).toBe(NO_SITE);
    expect(
      await f.move(
        null,
        today,
        (await f.people()).filter((p) => p.id === f.b.id),
      ),
    ).toHaveProperty("success");
    expect(locationOn((await siteCalendar(f.organizationId)).history[f.b.id], today)).toBe(NO_SITE);
  });
  it("retire une arrivée future et interdit d’archiver un site occupé", async () => {
    const id = await f.newSite("Lattes");
    const revision = (await f.sites()).sites[0].revision;
    await f.move(id, tomorrow);
    const archive = { op: "archive" as const, id, revision };
    expect(await changeSites(archive)).toHaveProperty("error");
    expect(
      await changeSites({ op: "cancel", siteId: null, date: tomorrow, people: await f.people() }),
    ).toHaveProperty("success");
    expect(await changeSites(archive)).toHaveProperty("success");
    expect(await f.move(id)).toHaveProperty("error");
    expect(await changeSites({ op: "restore", id, revision: (await f.sites()).sites[0].revision })).toHaveProperty(
      "success",
    );
    await f.move(id);
    expect(await changeSites({ ...archive, revision: (await f.sites()).sites[0].revision })).toHaveProperty(
      "error",
    );
  });
  it("isole les sociétés, contrôle le rôle et refuse tout le lot si une ligne est interdite", async () => {
    const site = await f.newSite("Centre");
    const foreign = await prisma.workSite.create({
      data: { organizationId: f.other, name: "Externe", nameKey: "externe", revision: randomUUID() },
    });
    expect(await f.move(foreign.id)).toHaveProperty("error");
    expect(await f.move(site, today, [...(await f.people()), { id: f.c.id, stamp: "x" }])).toHaveProperty("error");
    expect(await f.move(site, "2020-01-01")).toHaveProperty("error");
    expect((await f.sites()).staff.every((p) => !p.moves.length)).toBe(true);
    authState.userId = f.user;
    expect(await f.move(site)).toHaveProperty("error");
    expect(await changeSites(command)).toHaveProperty("error");
    authState.userId = f.owner;
    context.employee = true;
    expect(await changeSites(command)).toHaveProperty("error");
  });
  it("limite les sites proposés au responsable à ses fiches autorisées", async () => {
    const x = await f.newSite("Est"),
      y = await f.newSite("Ouest");
    await f.move(
      x,
      today,
      (await f.people()).filter((p) => p.id === f.a.id),
    );
    await f.move(
      y,
      today,
      (await f.people()).filter((p) => p.id === f.b.id),
    );
    const team = await loadWorkspace(f.manager);
    expect(team?.view === "team" && team.sites.map((s) => s.id)).toEqual([x]);
  });
  it("rattache le salarié à son embauche, sans créer de fiche si le site est invalide", async () => {
    const id = await f.newSite("Sud");
    const data = form({
      firstName: "Tom",
      lastName: "Essai",
      contractType: "CDI",
      weeklyHours: "35",
      hireDate: "2026-03-04",
      siteId: "missing",
    });
    [7, 7, 7, 7, 7, 0, 0].forEach((hours, i) => data.set("schedule." + i, String(hours)));
    expect(await createEmployee(undefined, data)).toHaveProperty("error");
    data.set("siteId", id);
    await expect(createEmployee(undefined, data)).rejects.toThrow("NEXT_REDIRECT");
    expect((await f.sites()).staff.filter((p) => p.name === "Tom Essai").map((p) => p.moves[0])).toEqual([
      { siteId: id, from: "2026-03-04", closed: null },
    ]);
  });
  it("résout deux demandes concurrentes sans écraser un transfert", async () => {
    const x = await f.newSite("Centre"),
      y = await f.newSite("Nord"),
      p = await f.people();
    const results = await Promise.all([f.move(x, today, p), f.move(y, today, p)]);
    expect(results.filter((r) => r.success)).toHaveLength(1);
    expect(new Set((await f.sites()).staff.map((s) => s.moves[0].siteId)).size).toBe(1);
  });
  it("modifie les congés sans écraser les autres informations et protège des formulaires périmés", async () => {
    const old = (await f.org()).updatedAt.toISOString();
    const leave = { paidLeaveMethod: "OUVRES", workedSolidarityDay: "1" };
    expect(await f.save("conges", leave)).toHaveProperty("error");
    expect(
      await f.save("conges", {
        ...leave,
        ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => ["paidLeaveWorkingDays." + i, "1"])),
      }),
    ).toEqual({ ok: true });
    const org = await f.org();
    expect(org.paidLeaveWorkingDays).toEqual([true, true, true, true, true, false, false]);
    expect(org.workedSolidarityDay).toBe(true);
    expect(org.payrollAddress).toBe("1 rue du test");
    expect(Number(org.healthPlanMonthlyAmount)).toBe(47);
    expect(Number(org.transportEmployerShare)).toBe(0.65);
    expect(Number(org.atmpRate)).toBe(1.75);
    expect(
      await saveCompanySection(
        "mutuelle",
        old,
        form({ healthPlanMonthlyAmount: "50", healthPlanEmployerRate: "50" }),
      ),
    ).toHaveProperty("error");
  });
  it("préserve une convention historique sans identifiant et refuse un autre nom inconnu", async () => {
    const name = "Libellé historique " + randomUUID();
    await prisma.organization.update({ where: { id: f.organizationId }, data: { conventionCollective: name } });
    const fields = { collectiveAgreementName: name, collectiveAgreementIdcc: "" };
    expect(await f.save("convention", fields)).toEqual({ ok: true });
    expect(await f.save("convention", { ...fields, collectiveAgreementName: name + " bis" })).toHaveProperty(
      "error",
    );
    expect(await f.org()).toMatchObject({ collectiveAgreementId: null, conventionCollective: name });
    expect(await f.save("convention", { ...fields, collectiveAgreementName: "" })).toEqual({ ok: true });
    expect((await f.org()).conventionCollective).toBeNull();
  });
  it("enregistre les avantages, vérifie les valeurs associées et refuse les écritures hors périmètre", async () => {
    const benefits = { mealVoucherEmployerShare: "55", mealVoucherFaceValue: "", transportEmployerShare: "65" };
    expect(await f.save("avantages", benefits)).toHaveProperty("error");
    expect(await f.save("avantages", { ...benefits, mealVoucherFaceValue: "12" })).toEqual({ ok: true });
    expect(Number((await f.org()).mealVoucherEmployerShare)).toBe(0.55);
    expect(await f.save("mutuelle", {})).toHaveProperty("error");
    authState.userId = f.user;
    expect(
      await f.save("mutuelle", { healthPlanMonthlyAmount: "0.1", healthPlanEmployerRate: "60" }),
    ).toHaveProperty("error");
    expect(await saveCompanySection("role", "ancienne", form({ functionalRole: "RH" }))).toHaveProperty("error");
    expect(await f.save("role", { functionalRole: "RH" })).toEqual({ ok: true });
    expect(Number((await f.org()).healthPlanMonthlyAmount)).toBe(47);
  });
});
