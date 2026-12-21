import { describe, expect, it } from "vitest";
import { computedDsnFixture, computedSnapshot } from "../../../scripts/payroll/dsn-computed-fixture";
import { assertLockedPaymentDate, parsePaymentDate, payrollPeriodBlocker } from "./bulletin/coverage";
import {
  AGIRC_ARRCO_RATES, CONTRIBUTION_RATES, MissingParameterError, PMSS, RGDU, SMIC_HOURLY, valueAt,
} from "./bulletin/params";
import { readLockedContributionSnapshot } from "./dsn-locked-contributions";
import { dsnNormForEventFile, selectDsnYear } from "./dsn-norm";
import { buildDsnP26V01Complete } from "./dsn-p26v01-complete";
import { dsnFileDay, dsnMonthBlocker } from "./dsn-period";
import { checkPayrollPeriodReadiness } from "./period-preflight";

const december = { year: 2026, month: 12 };
const january = { year: 2027, month: 1 };
const deferred = { period: december, paymentDate: "2027-01-05" };

describe("passage de décembre 2026 à janvier 2027", () => {
  it("sélectionne uniquement les paramètres publiés pour 2027", () => {
    const first = new Date("2027-01-01");
    const next = new Date("2028-01-01");
    expect(valueAt(PMSS, new Date("2026-12-31"), "PMSS").value).toBe(4005);
    expect(valueAt(PMSS, first, "PMSS")).toMatchObject({ value: 4075, source: expect.stringContaining("JORFARTI000055159299") });
    expect(valueAt(AGIRC_ARRCO_RATES, new Date("2027-12-31"), "Retraite")).toMatchObject({
      from: "2027-01-01", value: { retraiteT1Employee: 0.0315, retraiteT2Employer: 0.1295, cetEmployee: 0.0014, apecEmployer: 0.00036 },
    });
    // Smic inchangé au 1er janvier 2027 hors Mayotte (décret n° 2026-1196, Mayotte seule).
    expect(valueAt(SMIC_HOURLY, first, "Smic")).toMatchObject({ value: 12.51, from: "2027-01-01", source: expect.stringContaining("JORFTEXT000055279332") });
    expect(() => valueAt(SMIC_HOURLY, next, "Smic")).toThrow(MissingParameterError);
    expect(() => valueAt(CONTRIBUTION_RATES, first, "Cotisations")).toThrow(MissingParameterError);
    expect(() => valueAt(RGDU, first, "RGDU")).toThrow(MissingParameterError);
    expect(() => valueAt(PMSS, next, "PMSS")).toThrow(MissingParameterError);
    expect(() => valueAt(AGIRC_ARRCO_RATES, next, "Retraite")).toThrow(MissingParameterError);
  });

  it.each([1, 2, 12])("bloque le mois %i de 2027 dès le contrôle préalable et dans le moteur", (month) => {
    const period = { year: 2027, month };
    const result = checkPayrollPeriodReadiness([], period, { bulletinEngine: true });
    expect(result.issues).toContainEqual(expect.objectContaining({ code: "PERIOD_NOT_COVERED", severity: "BLOCKING" }));
    expect(() => computedSnapshot({ period })).toThrow(/paramètres légaux de 2027/);
    expect(dsnMonthBlocker(period)).toMatch(/P27V01.*2027/);
  });

  it("maintient les garde-fous de calendrier et de contributions annuelles", () => {
    expect(payrollPeriodBlocker(december)).toBeNull();
    expect(dsnMonthBlocker(december)).toBeNull();
    expect(dsnMonthBlocker({ year: 2026, month: 4 })).toMatch(/annuelles/);
    expect(payrollPeriodBlocker({ year: 2026, month: 13 })).toMatch(/invalide/);
    expect(() => dsnMonthBlocker({ year: 2028, month: 1 })).toThrow(/aucune norme/);
    expect(() => parsePaymentDate("2027-02-29")).toThrow(/invalide/);
    expect(() => parsePaymentDate("2026-12-32")).toThrow(/invalide/);
  });

  it("conserve le plafond et les cumuls de décembre lors du versement de janvier", () => {
    const withholding = { mode: "DEFAULT_GRID" as const };
    const original = computedSnapshot({ period: december, withholding }).bulletin;
    const shifted = computedSnapshot({ ...deferred, withholding }).bulletin;
    expect(shifted.ceiling.prorated).toBe(4005);
    expect(shifted.totals).toEqual(original.totals);
    expect(shifted.yearToDate.year).toBe(2026);
    expect(shifted.period.paymentDate).toBe("2027-01-05");
    const data = computedDsnFixture(2500, 151.67, false, undefined, false, deferred);
    data.fileDate = new Date("2027-01-06");
    const file = buildDsnP26V01Complete(data);
    expect(file).toContain("S10.G00.00.006,'P26V01'");
    expect(file).toContain("S20.G00.05.005,'01122026'");
    expect(file).toContain("S21.G00.50.001,'05012027'");
  });

  it("refuse les exonérations annuelles et abattements non couverts de l'année du versement", () => {
    const { employee } = computedSnapshot().inputs;
    expect(() => computedSnapshot({ ...deferred, overtime: { hoursFirstBand: 1 } })).toThrow(/cumuls.*2027/);
    expect(() => computedSnapshot({ ...deferred, employee: {
      ...employee, contract: "APPRENTISSAGE", hireDate: "2025-09-01", contractEndDate: "2027-08-31",
    } })).toThrow(/cumuls.*2027/);
    expect(() => computedSnapshot({ ...deferred, withholding: { mode: "DEFAULT_GRID" }, employee: {
      ...employee, contract: "CDD", hireDate: "2026-12-01", plannedContractDays: 45, contractEndDate: "2027-01-14",
    } })).toThrow(/abattement contrats courts/);
  });

  it("écarte les dates modifiées après calcul et les cumuls d'une autre année", () => {
    expect(() => assertLockedPaymentDate("2026-12-31", "2026-12-28")).not.toThrow();
    expect(() => assertLockedPaymentDate("2026-12-31", "2027-01-05")).toThrow(/calcul verrouillé/);
    expect(() => assertLockedPaymentDate("2027-01-05", "2027-01-06", "2027-01-05")).toThrow(/calcul verrouillé/);
    const snapshot = computedSnapshot(deferred);
    snapshot.bulletin.yearToDate.year = 2027;
    expect(() => readLockedContributionSnapshot(snapshot)).toThrow(/divergent/);
  });

  it("passe les signalements à la nouvelle norme à minuit à Paris", () => {
    expect(dsnNormForEventFile(dsnFileDay(new Date("2026-12-31T22:59:59Z")))).toBe("P26V01");
    expect(dsnNormForEventFile(dsnFileDay(new Date("2026-12-31T23:00:00Z")))).toBe("P27V01");
    expect(dsnFileDay(new Date("2026-07-14T22:01:00Z")).toISOString()).toBe("2026-07-15T00:00:00.000Z");
  });

  it("ouvre la dernière clôture, accepte le choix explicite et ignore une année inconnue ou dupliquée", () => {
    expect(selectDsnYear(undefined, 2026, january.year)).toBe(2026);
    expect(selectDsnYear("2027", 2026, 2026)).toBe(2027);
    expect(selectDsnYear("2100", undefined, 2027)).toBe(2027);
    expect(selectDsnYear(["2027", "2026"], 2026, 2027)).toBe(2026);
  });
});
