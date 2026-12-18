import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildDsnP26V01Complete } from "../../src/lib/payroll/dsn-p26v01-complete";
import { buildDsnP26V01Monthly } from "../../src/lib/payroll/dsn-p26v01";
import { mappedDsnFixture } from "./dsn-fixture";
import { computedDsnFixture } from "./dsn-computed-fixture";
import { buildDsnP26WorkEvent } from "../../src/lib/payroll/dsn-work-event";
import { workEventFixture } from "./dsn-work-event-fixture";
import { assertDsnValReportAccepted } from "../../src/lib/payroll/dsn-val-report";
import { createDsnValRunner } from "./dsn-val-runner";

const runner = createDsnValRunner({ directory: process.env.DSN_VAL_DIR, version: "2026.1.0.19", norm: "P26V01", label: "P26V01" });
const { validate, accept, output } = runner;
let acceptedCount = 0;

const single = mappedDsnFixture();
for (const gross of [2500, 6000]) {
  const cdd = computedDsnFixture(gross, 151.67, false, undefined, false, {
  employee: { id: "employee-test", displayName: "CDD Test", contract: "CDD", executive: false, hireDate: "2026-01-01", contractEndDate: "2026-02-15", plannedContractDays: 46 }, withholding: { mode: "DEFAULT_GRID" },
  });
  cdd.employees[0].contract.fixedTermReasonCode = "01"; // Cas synthétique : remplacement déclaré explicitement.
  accept(`bulletin-cdd-court-pas-neutre-${gross}`, buildDsnP26V01Complete(cdd));
}
for (const reason of ["01", "02", "03", "06"] as const) {
  for (const subrogation of [false, true]) accept(`signalement-arret-${reason}-${subrogation ? "subroge" : "direct"}`, buildDsnP26WorkEvent(workEventFixture(reason, subrogation)));
}
accept("signalement-reprise-maladie", buildDsnP26WorkEvent(workEventFixture("01", false, "05")));
accept("signalement-reprise-at-subroge", buildDsnP26WorkEvent(workEventFixture("06", true, "05")));
const content = buildDsnP26V01Complete(single);
accept("precontrole-identite-pas", buildDsnP26V01Monthly(single));
accept("salarie-unique", content);
const multiple = mappedDsnFixture();
const secondNir = "2860875123456";
multiple.employees.push({ ...multiple.employees[0], nir: secondNir, lastName: "MARTIN", firstName: "Lea" });
multiple.assessedBases.push(...single.assessedBases.map((base) => ({ ...base, employeeNir: secondNir })));
multiple.contributionBordereau.individualContributions.push(...single.contributionBordereau.individualContributions.map((contribution) => ({ ...contribution, employeeNir: secondNir })));
multiple.contributionBordereau.totalAmount *= 2;
multiple.contributionBordereau.aggregatedContributions = single.contributionBordereau.aggregatedContributions.map((aggregate) => ({ ...aggregate, payableAmount: aggregate.payableAmount * 2, ...(aggregate.baseAmount === undefined ? {} : { baseAmount: aggregate.baseAmount! * 2 }), ...(aggregate.contributionAmount === undefined ? {} : { contributionAmount: aggregate.contributionAmount! * 2 }) }));
multiple.payments[0].amount *= 2;
accept("plusieurs-salaries", buildDsnP26V01Complete(multiple));

for (const [label, gross, hours] of [["bulletin-2500", 2500, 151.67], ["bulletin-6000", 6000, 151.67], ["bulletin-temps-partiel", 1800, 121.33]] as const) {
  accept(label, buildDsnP26V01Complete(computedDsnFixture(gross, hours)));
}

const complementaryReport = validate("bulletin-complementaires", buildDsnP26V01Complete(computedDsnFixture(6000, 151.67, true)));
try { assertDsnValReportAccepted(complementaryReport); } catch (error) { console.error("Rapport synthétique complémentaire :", complementaryReport); throw error; }

const mobilityReport = validate("bulletin-forfait-social-mobilite", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, true, {
  headcount: 15, mobilityRatePercent: 1.85,
  mobilityDsn: { source: "URSSAF", communeCode: "75101", validFrom: "2026-01-01", validUntil: null, components: { vm: 1.2, vma: 0.5, vmr: 0.15 } },
})));
try { assertDsnValReportAccepted(mobilityReport); } catch (error) { console.error("Rapport synthétique forfait/mobilité :", mobilityReport); throw error; }

const executiveReport = validate("bulletin-cadre-seuil-50", buildDsnP26V01Complete(computedDsnFixture(3000, 151.67, true, { headcount: 50 }, true)));
try { assertDsnValReportAccepted(executiveReport); } catch (error) { console.error("Rapport synthétique cadre/FNAL :", executiveReport); throw error; }
acceptedCount += 3; // validés hors runner, avec leur propre message d'erreur

accept("bulletin-39h", buildDsnP26V01Complete(computedDsnFixture(3000, 169, false, undefined, false, {
  pay: { monthlyBaseSalary: 3000, contractMonthlyHours: 169, structuralOvertimeMonthlyHours: 17.33, structuralOvertimeRate: 0.25, schedule: [7.8, 7.8, 7.8, 7.8, 7.8, 0, 0] },
})));
accept("bulletin-hs", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, { overtime: { hoursFirstBand: 5 } })));
accept("bulletin-hc", buildDsnP26V01Complete(computedDsnFixture(1800, 121.33, false, undefined, false, { complementaryHours: { hoursWithinTenth: 4 } })));
accept("bulletin-sans-solde", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  absences: [{ id: "unpaid", kind: "UNPAID_LEAVE", start: "2026-01-12", end: "2026-01-16" }],
})));
for (const kind of ["SICK_LEAVE", "WORK_ACCIDENT", "MATERNITY", "PATERNITY"] as const) {
  const accident = kind === "WORK_ACCIDENT" ? { workAccidentDate: "2026-01-12" } : {};
  for (const subrogation of [false, true]) {
    accept(`bulletin-${kind}-${subrogation ? "subrogation" : "direct"}`, buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false,
      { ijssSubrogation: subrogation }, false,
      { absences: [{ id: "stoppage", kind, start: "2026-01-12", end: "2026-01-16", ijssGrossAmount: 100 }] },
      { stoppage: { ...accident, ...(subrogation ? { subrogationStartDate: "2026-01-12", subrogationEndDate: "2026-01-16" } : {}) } },
    )));
  }
}

for (const referenceGross of [12000, 60000]) {
  accept(`bulletin-cp-${referenceGross === 12000 ? "maintien" : "dixieme"}`, buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
    absences: [{ id: "cp", kind: "PAID_LEAVE", start: "2026-01-12", end: "2026-01-16" }],
    paidLeave: { previousAcquired: 30, previousTaken: 0, currentAcquired: 0, currentTaken: 0, referenceGross, referenceAcquiredDays: 30 },
  })));
}
const ordinaryEmployee = { id: "employee-test", displayName: "Maxime Dupont", contract: "CDI" as const, executive: false, hireDate: "2026-01-12" };
accept("bulletin-reprise-premier-fevrier", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false,
  { ijssSubrogation: false }, false, { period: { year: 2026, month: 2 }, absences: [{ id: "previous-stoppage", kind: "SICK_LEAVE", start: "2026-01-20", end: "2026-01-31" }] },
  { "previous-stoppage": { returnDate: "2026-02-01", returnReasonCode: "01" } },
)));
accept("bulletin-entree-12-janvier", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, { employee: ordinaryEmployee })));
accept("bulletin-droits-chomage-18000", buildDsnP26V01Complete(computedDsnFixture(18000)));

// Apprentis : part exonérée en CTP 726, surplus au régime général, chômage en CTP 423, exonération Agirc-Arrco 109.
const apprenticeEmployee = (hireDate: string) => ({ id: "employee-test", displayName: "Lina Apprentie", contract: "APPRENTISSAGE" as const, executive: false, hireDate, contractEndDate: "2027-08-31" });
accept("bulletin-apprenti-50-smic", buildDsnP26V01Complete(computedDsnFixture(1100, 151.67, false, undefined, false, { employee: apprenticeEmployee("2025-09-01") })));
accept("bulletin-apprenti-79-smic-sous-seuil", buildDsnP26V01Complete(computedDsnFixture(1300, 151.67, false, undefined, false, { employee: apprenticeEmployee("2024-09-01") })));
accept("bulletin-apprenti-loi-1987", buildDsnP26V01Complete(computedDsnFixture(1500, 151.67, false, { headcount: 15 }, false, { employee: apprenticeEmployee("2025-09-01") })));

// Autres éléments de revenu brut : titres-restaurant, transport public, avantage véhicule, frais au réel et au forfait, FMD.
accept("bulletin-titres-transport-avantages-frais", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  mealVouchers: { count: 20, faceValue: 13, employerShare: 0.6 },
  publicTransport: { monthlySubscription: 90.8, employerShare: 0.5 },
  benefitsInKind: [{ code: "BENEFIT_VEHICLE", label: "Avantage en nature véhicule", amount: 180 }, { code: "BENEFIT_MEAL", label: "Avantage en nature nourriture", amount: 105 }],
  expenses: [{ code: "EXPENSE_REAL", label: "Frais sur justificatifs", amount: 42.5 }, { code: "EXPENSE_KILOMETRIC", label: "Indemnités kilométriques", amount: 60 }, { code: "SUSTAINABLE_MOBILITY", label: "Forfait mobilités durables", amount: 25 }],
})));

// Fins de contrat : démission avec préavis effectué, licenciement avec préavis payé non effectué,
// rupture conventionnelle (contribution 719, CSG sans abattement), fin de CDD avec indemnité de précarité.
const notice = { conventionSignatureDate: null, dismissalProcedureDate: null, lastWorkedPaidDate: null, transactionPending: false, legalSeveranceAmount: null };
const leavingEmployee = (contract: "CDI" | "CDD", end: string, hireDate = "2024-01-01") => ({ id: "employee-test", displayName: "Maxime Dupont", contract, executive: false, hireDate, contractEndDate: end, ...(contract === "CDD" ? { plannedContractDays: 92 } : {}) });
accept("sortie-demission", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  employee: leavingEmployee("CDI", "2026-01-20"),
  termination: { reason: "DEMISSION", paidLeaveCompensation: { amount: 800 }, dsn: { ...notice, endReasonCode: "059", notificationDate: "2025-12-20", noticeTypeCode: "01", noticeStartDate: "2025-12-21", noticeEndDate: "2026-01-20" } },
})));
accept("sortie-licenciement", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  employee: leavingEmployee("CDI", "2026-01-31"),
  termination: { reason: "LICENCIEMENT", noticeCompensation: 2500, paidLeaveCompensation: { amount: 600 }, severance: { amount: 3000, legalOrConventionalMinimum: 2500, previousYearGross: 30000 },
    dsn: { ...notice, endReasonCode: "020", notificationDate: "2026-01-05", dismissalProcedureDate: "2025-12-15", lastWorkedPaidDate: "2026-01-05", noticeTypeCode: "02", noticeStartDate: "2026-01-06", noticeEndDate: "2026-01-31", legalSeveranceAmount: 2000 } },
})));
accept("sortie-rupture-conventionnelle", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  employee: leavingEmployee("CDI", "2026-01-31"),
  termination: { reason: "RUPTURE_CONVENTIONNELLE", paidLeaveCompensation: { amount: 500 }, severance: { amount: 4000, legalOrConventionalMinimum: 3000, previousYearGross: 30000 },
    dsn: { ...notice, endReasonCode: "043", notificationDate: null, conventionSignatureDate: "2025-12-10", noticeTypeCode: "90", noticeStartDate: null, noticeEndDate: null } },
})));
const cddEnd = computedDsnFixture(2500, 151.67, false, undefined, false, {
  employee: leavingEmployee("CDD", "2026-01-31", "2025-11-01"),
  termination: { reason: "FIN_CDD", paidLeaveCompensation: { amount: 400 }, cddEndAllowance: { amount: 600 },
    dsn: { ...notice, endReasonCode: "031", notificationDate: null, noticeTypeCode: "90", noticeStartDate: null, noticeEndDate: null } },
});
cddEnd.employees[0].contract.fixedTermReasonCode = "02"; // Cas synthétique : accroissement temporaire d'activité.
accept("sortie-fin-cdd", buildDsnP26V01Complete(cddEnd));

// Primes non mensuelles : 13e mois rattaché à l'année écoulée, prime exceptionnelle, prime non liée à l'activité.
accept("bulletin-13e-mois", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  bonuses: [{ code: "YEAR_END_BONUS", label: "13e mois", amount: 2500, excludedFromPaidLeaveBase: true, dsn: { type: "027", attachmentStart: "2025-01-01", attachmentEnd: "2025-12-31" } }],
})));
accept("bulletin-primes-026-028", buildDsnP26V01Complete(computedDsnFixture(2500, 151.67, false, undefined, false, {
  bonuses: [
    { code: "EXCEPTIONAL_BONUS", label: "Prime exceptionnelle", amount: 400, excludedFromPaidLeaveBase: true, dsn: { type: "026", attachmentStart: "2025-10-01", attachmentEnd: "2025-12-31" } },
    { code: "VACATION_BONUS", label: "Prime de naissance", amount: 150, excludedFromPaidLeaveBase: true, dsn: { type: "028", attachmentStart: null, attachmentEnd: null } },
  ],
})));

// Paie de démonstration produite de bout en bout sur PostgreSQL (scripts/payroll/demo-dsn-e2e.ts).
const demoDirectory = process.env.DEMO_DSN_DIR;
if (demoDirectory) {
  const files = readdirSync(demoDirectory).filter((file) => file.endsWith(".txt")).sort();
  if (files.length === 0) throw new Error(`Aucune DSN de démonstration dans ${demoDirectory}.`);
  for (const file of files) accept(file.replace(/\.txt$/, ""), readFileSync(join(demoDirectory, file), "utf8"));
}

// DSN de décembre 2026 constituée en janvier 2027 : toujours P26V01. Dsn-Val 2026.1.0.19 n'admet
// que la NAF rév. 2 en APEN/APET (CRE-11), même pour un fichier de 2027 : le cas NAF 2025 doit
// être refusé tant qu'une version de l'outil ne l'admet pas. Si ce témoin devient accepté, la NAF
// 2025 est admise en P26V01 : mettre à jour apeNomenclaturesFor et l'avertissement de préparation.
const paidInJanuary = computedDsnFixture(2500, 151.67, false, undefined, false, {
  period: { year: 2026, month: 12 }, paymentDate: "2027-01-05",
});
paidInJanuary.fileDate = new Date("2027-01-06T09:00:00.000Z");
accept("bulletin-decembre-2026-verse-janvier-2027", buildDsnP26V01Complete(paidInJanuary));
const december = mappedDsnFixture();
december.period = { year: 2026, month: 12, paymentDate: new Date("2026-12-31T00:00:00.000Z") };
december.fileDate = new Date("2027-01-05T09:00:00.000Z");
accept("decembre-2026-production-janvier-naf-rev2", buildDsnP26V01Complete(december));
december.emitter.enterpriseApenCode = "6210Y";
december.establishment.nafCode = "6210Y";
runner.expectRejected("decembre-2026-production-janvier-naf-2025", buildDsnP26V01Complete(december));

// Témoin négatif : l'outil doit réellement détecter un bloc obligatoire supprimé.
runner.expectRejected("temoin-invalide", content.replace(/^S21\.G00\.71\.002,.*\r\n/m, ""));
console.log(`Dsn-Val 2026.1.0.19 : ${runner.accepted() + acceptedCount} fixtures P26V01 acceptées sans anomalie ; témoin invalide et NAF 2025 refusés.`);
console.log(`Rapports : ${output}`);
