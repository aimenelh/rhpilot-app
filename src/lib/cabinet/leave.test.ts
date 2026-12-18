import { describe, expect, it } from "vitest";
import { countLeave, projectLeave, weekdayMask, type LeaveCalendar, type LeaveSource } from "./leave";

const calendar: LeaveCalendar = {
  method: "OUVRES",
  companyWeek: weekdayMask("12345"),
  weekdays: "12345",
  profiles: [],
  holidays: { alsaceMoselle: false, workedSolidarityDay: false },
};
const ref: LeaveSource = {
  asOf: "2026-11-30",
  source: "CABINET",
  remaining: 10.5,
  accruing: 7.25,
  method: "OUVRES",
};
const trip = { start: "2026-12-18", end: "2026-12-21" };
const today = "2026-12-18";
const leave = { ...trip, id: "1", status: "VALIDATED" };

describe("Une seule projection des congés", () => {
  it("distingue les jours ouvrés des jours ouvrables et calcule la reprise", () => {
    expect(countLeave(calendar, trip)).toEqual({
      days: ["2026-12-18", "2026-12-21"],
      back: "2026-12-22",
      issue: null,
    });
    expect(countLeave({ ...calendar, method: "OUVRABLES" }, trip).days).toEqual([
      "2026-12-18",
      "2026-12-19",
      "2026-12-21",
    ]);
  });
  it("respecte les jours fériés et le planning à temps partiel en vigueur", () => {
    const c = { ...calendar, profiles: [{ start: "2026-12-01", end: null, week: [7, 0, 7, 0, 7, 0, 0] }] };
    expect(countLeave(c, { start: "2026-12-22", end: "2026-12-23" })).toEqual({
      days: ["2026-12-23", "2026-12-24"],
      back: "2026-12-28",
      issue: null,
    });
  });
  it("reporte uniquement le samedi après un relevé arrêté le vendredi", () => {
    const c: LeaveCalendar = { ...calendar, method: "OUVRABLES" };
    const row = { ...leave, start: "2026-07-31", end: "2026-07-31" };
    expect(countLeave(c, row, "2026-08-01", "2026-08-31").days).toEqual(["2026-08-01"]);
    expect(projectLeave({ ...ref, asOf: row.end, method: c.method }, c, [row], today).confirmed).toBe(1);
  });
  it("évite les doubles déductions, ignore les refus et sépare les acquisitions", () => {
    const pending = { ...leave, id: "2", status: "TO_VALIDATE", start: "2026-12-21", end: "2026-12-22" };
    const view = projectLeave(
      ref,
      calendar,
      [
        leave,
        pending,
        { ...leave, id: "3", status: "REJECTED", end: "2026-12-31" },
        { ...leave, id: "4", start: "2026-11-30", end: "2026-11-30" },
      ],
      today,
      { start: "2026-12-24", end: "2026-12-25" },
    );
    expect(view).toMatchObject({
      confirmed: 2,
      pending: 1,
      available: 7.5,
      estimate: { requested: 1, back: "2026-12-28", after: 6.5 },
    });
    expect(view.rows).toHaveLength(2);
  });
  it("ne donne aucun solde fictif et laisse le décompte en attente sans horaire", () => {
    expect(projectLeave(null, calendar, [], today, trip)).toMatchObject({
      available: null,
      estimate: { requested: 2, after: null },
    });
    expect(projectLeave(ref, { ...calendar, weekdays: null }, [], today, trip).estimate).toMatchObject({
      requested: null,
      after: null,
      reason: expect.any(String),
    });
    expect(projectLeave(ref, { ...calendar, weekdays: null }, [leave], today)).toMatchObject({
      confirmed: null,
      available: null,
    });
    expect(
      projectLeave(
        ref,
        { ...calendar, weekdays: null },
        [{ ...leave, start: ref.asOf, end: ref.asOf }],
        today,
      ).available,
    ).toBe(10.5);
    expect(countLeave({ ...calendar, companyWeek: null }, trip).issue).toBeTruthy();
  });
  it("écarte la projection si les dates recouvrent le relevé ou une demande", () => {
    expect(projectLeave(ref, calendar, [leave], today, trip).estimate?.after).toBeNull();
    expect(projectLeave(ref, calendar, [], today, { ...trip, start: ref.asOf }).estimate?.after).toBeNull();
  });
});
