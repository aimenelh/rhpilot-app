import { describe, expect, it } from "vitest";
import { computePayslip } from "./compute";
import { FULL_TIME_SCHEDULE } from "./calendar";
import { BulletinLayoutError, classifyContributions } from "./layout";
import type { PayslipInput } from "./types";

function input(overrides: Partial<PayslipInput> = {}): PayslipInput {
  return {
    period: { year: 2026, month: 3 },
    organization: { headcount: 25, atmpRatePercent: 1.2, mobilityRatePercent: 1.6, territory: "METROPOLE", healthPlan: { monthlyAmount: 60, employerShare: 0.5 }, ijssSubrogation: true, paidLeaveMethod: "OUVRABLES" },
    employee: { id: "e1", displayName: "Léa Martin", contract: "CDI", executive: false, hireDate: "2022-04-01" },
    pay: { monthlyBaseSalary: 2000, contractMonthlyHours: 151.67, schedule: FULL_TIME_SCHEDULE },
    withholding: { mode: "PERSONALIZED", rate: 0.02 },
    ...overrides,
  };
}

const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

describe("bulletin rénové : rangement des cotisations dans les rubriques du modèle", () => {
  const cadre = computePayslip(input({
    organization: { ...input().organization, prevoyance: { cadre: { employeeT1: 0, employerT1: 0.015, employeeT2: 0.01, employerT2: 0.01 } } },
    employee: { id: "e2", displayName: "Karim Benali", contract: "CDI", executive: true, hireDate: "2021-09-01" },
    pay: { monthlyBaseSalary: 5200, contractMonthlyHours: 151.67, schedule: FULL_TIME_SCHEDULE },
    overtime: { hoursFirstBand: 4 },
  }));
  const rubrics = classifyContributions(cadre);

  it("redonne exactement les totaux salariaux et patronaux du moteur", () => {
    const parts = [...rubrics.values()].flat();
    expect(sum(parts.map((part) => part.amount))).toBeCloseTo(cadre.totals.employeeContributions, 2);
    expect(sum(parts.map((part) => part.employerAmount))).toBeCloseTo(cadre.totals.employerContributions, 2);
  });

  it("répartit la CET entre les lignes de tranche 1 et de tranche 2 sans rien perdre", () => {
    const cet = cadre.lines.find((line) => line.code === "CET")!;
    const cetParts = [...(rubrics.get("RETRAITE_T1") ?? []), ...(rubrics.get("RETRAITE_T2") ?? [])].filter((part) => part.label.startsWith("Contribution d'équilibre technique"));
    expect(cetParts).toHaveLength(2);
    expect(sum(cetParts.map((part) => part.amount))).toBeCloseTo(cet.amount ?? 0, 2);
    expect(sum(cetParts.map((part) => part.employerAmount))).toBeCloseTo(cet.employerAmount ?? 0, 2);
  });

  it("place la prévoyance dans les cotisations facultatives et la frais de santé dans Santé", () => {
    expect(rubrics.get("PREVOYANCE")).toHaveLength(1);
    expect(rubrics.get("PREVOYANCE_T2")).toHaveLength(1);
    expect(rubrics.get("FRAIS_SANTE")).toHaveLength(1);
  });

  it("range la CRDS des heures exonérées avec la CSG des revenus non imposables", () => {
    const nonTaxable = rubrics.get("CSG_NON_IMPOSABLE") ?? [];
    expect(nonTaxable.some((part) => part.label.startsWith("CRDS"))).toBe(true);
    const crds = nonTaxable.find((part) => part.label.startsWith("CRDS"))!;
    expect(crds.rate).toBeCloseTo(0.005, 6);
    expect(crds.base).toBe(cadre.lines.find((line) => line.code === "CSG_NON_IMPOSABLE")?.base);
  });

  it("bloque l'édition si une cotisation n'a pas de rubrique", () => {
    const unknown = { ...cadre, lines: [...cadre.lines, { code: "INCONNUE", label: "Cotisation inconnue", section: "RETRAITE" as const, base: 100, amount: 1, employerAmount: 1, source: "test" }] };
    expect(() => classifyContributions(unknown)).toThrow(BulletinLayoutError);
  });

  it("bloque l'édition si les rubriques ne redonnent pas les totaux", () => {
    const broken = { ...cadre, totals: { ...cadre.totals, employeeContributions: cadre.totals.employeeContributions + 1 } };
    expect(() => classifyContributions(broken)).toThrow(/total des cotisations/);
  });
});

describe("bulletin rénové : net des heures exonérées", () => {
  it("retient le brut exonéré diminué de la CSG déductible afférente, et le cumule", () => {
    const first = computePayslip(input({ overtime: { hoursFirstBand: 5 } }));
    const csgBase = first.lines.find((line) => line.code === "CSG_NON_IMPOSABLE")!.base!;
    const expected = Math.round((first.totals.overtimeTaxExemptGross! - Math.round(csgBase * 0.068 * 100) / 100) * 100) / 100;
    expect(first.totals.overtimeTaxExemptNet).toBe(expected);
    expect(first.yearToDate.overtimeTaxExemptNet).toBe(expected);

    const second = computePayslip(input({ period: { year: 2026, month: 4 }, overtime: { hoursFirstBand: 5 }, yearToDate: first.yearToDate }));
    expect(second.yearToDate.overtimeTaxExemptNet).toBeCloseTo(expected + second.totals.overtimeTaxExemptNet!, 2);
  });

  it("vaut zéro sans heures exonérées", () => {
    const result = computePayslip(input());
    expect(result.totals.overtimeTaxExemptNet).toBe(0);
    expect(result.yearToDate.overtimeTaxExemptNet).toBe(0);
  });
});
