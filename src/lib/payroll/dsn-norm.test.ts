import { describe, expect, it } from "vitest";
import { apeNomenclatureOf, apeNomenclaturesFor, assertApeCode, assertDsnBirthYear, dsnDeclaresApeCodes, dsnNormForEventFile, dsnNormForMonth } from "./dsn-norm";
import { buildDsnP26V01Monthly } from "./dsn-p26v01";
import { buildDsnP26WorkEvent } from "./dsn-work-event";
import { mappedDsnFixture } from "../../../scripts/payroll/dsn-fixture";
import { workEventFixture } from "../../../scripts/payroll/dsn-work-event-fixture";
import { computedSnapshot } from "../../../scripts/payroll/dsn-computed-fixture";
import { mapLockedContributions } from "./dsn-locked-contributions";

const rows = (file: string) => file.split("\r\n").filter(Boolean);
const value = (file: string, code: string) => rows(file).find((row) => row.startsWith(`${code},`))?.slice(code.length + 2, -1);

describe("norme DSN et nomenclature APE", () => {
  it("prend la norme du mois principal déclaré, décembre 2026 restant en P26V01", () => {
    expect(dsnNormForMonth(2026)).toBe("P26V01");
    expect(dsnNormForMonth(2027)).toBe("P27V01");
    expect(() => dsnNormForMonth(2028)).toThrow(/aucune norme/);
    expect(dsnNormForEventFile(new Date("2026-12-31T23:00:00.000Z"))).toBe("P26V01");
    expect(dsnNormForEventFile(new Date("2027-01-04T08:00:00.000Z"))).toBe("P27V01");
    expect(dsnDeclaresApeCodes("P26V01")).toBe(true);
    expect(dsnDeclaresApeCodes("P27V01")).toBe(false);
  });

  it("n'admet la NAF 2025 qu'à partir des fichiers de 2027, sans mélanger les deux nomenclatures", () => {
    expect(apeNomenclaturesFor(new Date("2026-12-31T12:00:00.000Z"))).toEqual(["NAF_REV2"]);
    expect(apeNomenclaturesFor(new Date("2027-01-02T12:00:00.000Z"))).toEqual(["NAF_REV2", "NAF_2025"]);
    expect(apeNomenclatureOf("6201Z")).toBe("NAF_REV2");
    expect(apeNomenclatureOf("4711F")).toBe("NAF_REV2");
    expect(apeNomenclatureOf("6210Y")).toBe("NAF_2025");
    expect(apeNomenclatureOf("5611G")).toBe("NAF_2025");
    expect(apeNomenclatureOf("6201M")).toBeNull();
    expect(assertApeCode("62.01Z", "le code", ["NAF_REV2"])).toBe("6201Z");
    expect(assertApeCode("62.10Y", "le code", ["NAF_REV2", "NAF_2025"])).toBe("6210Y");
    expect(() => assertApeCode("6210Y", "le code", ["NAF_REV2"])).toThrow(/avant janvier 2027/);
    expect(() => assertApeCode("6201M", "le code", ["NAF_REV2", "NAF_2025"])).toThrow(/ni à la NAF/);
    expect(() => assertApeCode("621", "le code", ["NAF_REV2"])).toThrow(/5 caractères/);
  });

  it("limite l'année de naissance à 19xx et 20xx en P27V01 seulement", () => {
    expect(() => assertDsnBirthYear(new Date("1899-12-31T00:00:00.000Z"), "P27V01")).toThrow(/1900 et 2099/);
    expect(() => assertDsnBirthYear(new Date("1899-12-31T00:00:00.000Z"), "P26V01")).not.toThrow();
    expect(() => assertDsnBirthYear(new Date("1986-08-10T00:00:00.000Z"), "P27V01")).not.toThrow();
  });
});

describe("DSN mensuelle selon la norme", () => {
  it("garde les codes NAF rév. 2 pour une DSN constituée en 2026", () => {
    const file = buildDsnP26V01Monthly(mappedDsnFixture());
    expect(value(file, "S10.G00.00.006")).toBe("P26V01");
    expect(value(file, "S21.G00.06.003")).toBe("6201Z");
    expect(value(file, "S21.G00.11.002")).toBe("6201Z");
  });

  it("refuse la NAF 2025 en 2026 et l'admet pour la DSN de décembre 2026 constituée en janvier 2027", () => {
    const december = mappedDsnFixture();
    december.period = { year: 2026, month: 12, paymentDate: new Date("2026-12-31T00:00:00.000Z") };
    december.fileDate = new Date("2026-12-31T09:00:00.000Z");
    december.emitter.enterpriseApenCode = "62.10Y";
    december.establishment.nafCode = "6210Y";
    expect(() => buildDsnP26V01Monthly(december)).toThrow(/avant janvier 2027/);
    december.fileDate = new Date("2027-01-05T09:00:00.000Z");
    const file = buildDsnP26V01Monthly(december);
    expect(value(file, "S10.G00.00.006")).toBe("P26V01");
    expect(value(file, "S21.G00.06.003")).toBe("6210Y");
    december.emitter.enterpriseApenCode = "6201Z";
    december.establishment.nafCode = "6201Z";
    expect(value(buildDsnP26V01Monthly(december), "S21.G00.11.002")).toBe("6201Z");
  });

  it("produit une DSN P27V01 sans APEN ni APET pour un mois de 2027", () => {
    const january = mappedDsnFixture();
    january.period = { year: 2027, month: 1, paymentDate: new Date("2027-01-29T00:00:00.000Z") };
    january.fileDate = new Date("2027-02-03T09:00:00.000Z");
    january.emitter.enterpriseApenCode = null;
    january.establishment.nafCode = null;
    const file = buildDsnP26V01Monthly(january);
    expect(value(file, "S10.G00.00.006")).toBe("P27V01");
    expect(rows(file).some((row) => row.startsWith("S21.G00.06.003,") || row.startsWith("S21.G00.11.002,"))).toBe(false);
    expect(value(file, "S21.G00.06.001")).toBeDefined();
    expect(value(file, "S21.G00.11.001")).toBeDefined();
  });
});

describe("signalements selon la date du fichier", () => {
  it("passe en P27V01 pour un signalement constitué en 2027, même pour un arrêt commencé en 2026", () => {
    const event = workEventFixture("01", false);
    event.fileDate = new Date("2027-01-04T09:00:00.000Z");
    expect(value(buildDsnP26WorkEvent(event), "S10.G00.00.006")).toBe("P27V01");
    expect(value(buildDsnP26WorkEvent(workEventFixture("01", false)), "S10.G00.00.006")).toBe("P26V01");
  });
});

describe("cotisations patronales de retraite transmises à l'Urssaf", () => {
  const cadreAboveCeiling = () => {
    const snapshot = computedSnapshot({ employee: { id: "haut-salaire", displayName: "Salaire Test", contract: "CDI", executive: false, hireDate: "2024-01-01" }, pay: { monthlyBaseSalary: 6000, contractMonthlyHours: 151.67, schedule: [7, 7, 7, 7, 7, 0, 0] } });
    return { snapshot, employeeNir: "1860875123456", urssafSiret: "75366412700077", retirementOps: "44832375800038" };
  };
  const employerOf = (snapshot: ReturnType<typeof computedSnapshot>, code: string) => snapshot.bulletin.lines.find((line) => line.code === code)?.employerAmount ?? 0;

  it("regroupe tranche 2 et CET patronale en 146 en P26V01", () => {
    const input = cadreAboveCeiling();
    const mapped = mapLockedContributions(input);
    const codes = mapped.individual.map((item) => item.code);
    expect(codes).toContain("146");
    expect(codes).not.toContain("148");
    const expected = Math.round((employerOf(input.snapshot, "RETRAITE_T2") + employerOf(input.snapshot, "CET")) * 100) / 100;
    expect(mapped.individual.find((item) => item.code === "146")?.contributionAmount).toBe(expected);
  });

  it("déclare la CET patronale en 148 et la tranche 2 hors CET en 146 en P27V01", () => {
    const input = cadreAboveCeiling();
    const mapped = mapLockedContributions({ ...input, normVersion: "P27V01" });
    const t2 = mapped.individual.find((item) => item.code === "146");
    const cet = mapped.individual.find((item) => item.code === "148");
    expect(t2?.contributionAmount).toBe(Math.round(employerOf(input.snapshot, "RETRAITE_T2") * 100) / 100);
    expect(cet?.contributionAmount).toBe(Math.round(employerOf(input.snapshot, "CET") * 100) / 100);
    expect(cet?.baseCode).toBe("03");
    expect(cet?.opsIdentifier).toBe("75366412700077");
    expect(cet?.mappingVersion).toBe("P27V01-RG-2027.1");
  });
});
