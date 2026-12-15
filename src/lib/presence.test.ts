import { describe, it, expect } from "vitest";
import { advance, canSelect, dateStrip, paletteFor } from "./presence";
import { stopsFor, nextStep } from "@/components/tour/guide";
describe("Planning des présences", () => {
  it("distingue les congés payés de la paternité avec ou sans couleur", () => {
    const cp = paletteFor("PAID_LEAVE"),
      pat = paletteFor("PATERNITY");
    expect(cp.color).not.toEqual(pat.color);
    expect(cp.wash).not.toEqual(pat.wash);
    expect(cp.code).not.toEqual(pat.code);
  });
  it("saute les week-ends et jours fériés sauf en vue complète", () => {
    expect(dateStrip("2026-12-24", 5, false)).toEqual([
      "2026-12-24",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
    ]);
    expect(advance("2026-12-31", 1, false)).toBe("2027-01-04");
    expect(advance("2027-01-04", -1, false)).toBe("2026-12-31");
    expect(advance("2026-12-24", 1, true)).toBe("2026-12-25");
  });
  it("accepte une sélection inversée et ne traverse ni contrat ni demande existante", () => {
    const emp = { id: "a", from: "2026-12-03", until: "2026-12-28" };
    expect(canSelect(emp, [], "2026-12-07", "2026-12-03")?.start).toBe("2026-12-03");
    expect(canSelect(emp, [], "2026-12-02", "2026-12-07")).toBeNull();
    expect(canSelect(emp, [], "2026-12-27", "2026-12-30")).toBeNull();
    expect(
      canSelect(
        emp,
        [{ employeeId: "a", start: "2026-12-06", end: "2026-12-06", approved: false }],
        "2026-12-03",
        "2026-12-07",
      ),
    ).toBeNull();
  });
});
describe("Prise en main", () => {
  it("respecte les rubriques du compte et retrouve une étape par sa clé", () => {
    const stops = stopsFor(false, ["people", "calendar", "timeline", "copilot", "day"]);
    expect(stops.map((s) => s.key)).toEqual(["staff", "journey", "day", "month", "copilot"]);
    expect(
      nextStep(
        stops.map((s) => s.key),
        "pay",
      ),
    ).toBe(0);
    expect(
      nextStep(
        stops.map((s) => s.key),
        "day",
      ),
    ).toBe(3);
  });
  it("bascule sur le salarié et le parcours réellement créés", () => {
    const list = stopsFor(true, ["pay", "portal", "leave"], {
      configured: true,
      employeeId: "emp",
      journey: { employee: "emp", id: "evt" },
    });
    expect(list.find((s) => s.key === "journey")?.link).toBe("/dashboard/employees/emp?parcours=evt");
    expect(list.find((s) => s.key === "staff")?.confirmed).toBe(true);
    expect(list.some((s) => s.key === "pay")).toBeTruthy();
  });
});
