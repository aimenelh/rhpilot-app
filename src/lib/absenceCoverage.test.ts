import { describe, it, expect } from "vitest";
import { absenceCount, busiestDay } from "./absenceCoverage";
const people = [
  { id: "a", from: "2026-01-01", until: null },
  { id: "b", from: "2026-01-01", until: "2026-12-24" },
  { id: "c", from: "2026-12-23", until: null },
];
const proposal = { employeeId: "a", start: "2026-12-21", end: "2026-12-28", approved: false };
const approved = { ...proposal, employeeId: "b", approved: true, start: "2026-12-22" };
describe("Aperçu des absences du planning", () => {
  it("déduplique et écarte les dossiers en attente", () => {
    expect(absenceCount(people, [approved, approved, proposal], "2026-12-22")).toEqual({
      day: "2026-12-22",
      absent: 1,
      total: 2,
    });
  });
  it("tient compte des entrées et des fins de contrat", () => {
    expect(absenceCount(people, [approved], "2026-12-25")).toEqual({ day: "2026-12-25", absent: 0, total: 2 });
    expect(absenceCount(people, [approved], "2026-12-24")).toEqual({ day: "2026-12-24", absent: 1, total: 3 });
  });
  it("n’ajoute que la demande examinée, sans modifier les données", () => {
    const records = [
      proposal,
      approved,
      { ...proposal, employeeId: "c" },
      { ...proposal, approved: true, employeeId: "inconnu" },
    ];
    expect(busiestDay(people, records, proposal)).toEqual({ day: "2026-12-22", absent: 2, total: 2 });
    expect(records[0].approved).toBe(false);
    expect(busiestDay(people, records, { ...proposal, employeeId: "b" })).toBeNull();
  });
});
