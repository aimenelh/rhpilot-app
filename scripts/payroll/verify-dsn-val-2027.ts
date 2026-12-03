/**
 * Contrôle officiel de la norme P27V01 (DSN de 2027) avec Dsn-Val 2027.1.0.6.
 *
 * Le moteur de paie ne calcule pas encore 2027 (paramètres légaux non publiés) : les cas sont
 * calculés en 2026 puis décalés d'un an. Ce contrôle porte donc sur la structure P27V01 (rubriques
 * retirées, CET patronale en 148, contrôles de datation), pas sur les montants de 2027.
 */
import { buildDsnP26V01Complete, type DsnP26CompleteInput } from "../../src/lib/payroll/dsn-p26v01-complete";
import { buildDsnP26V01Monthly } from "../../src/lib/payroll/dsn-p26v01";
import { buildDsnP26WorkEvent } from "../../src/lib/payroll/dsn-work-event";
import { computedDsnFixture } from "./dsn-computed-fixture";
import { mappedDsnFixture } from "./dsn-fixture";
import { workEventFixture } from "./dsn-work-event-fixture";
import { createDsnValRunner, shiftDsnYears } from "./dsn-val-runner";

const runner = createDsnValRunner({ directory: process.env.DSN_VAL_2027_DIR, version: "2027.1.0.6", norm: "P27V01", label: "P27V01" });
const { accept } = runner;

/** Cas de 2026 transposé en 2027 : fichier constitué le 5 du mois suivant, sans codes APE. */
function in2027(input: DsnP26CompleteInput): DsnP26CompleteInput {
  const shifted = shiftDsnYears(input, 1);
  shifted.fileDate = new Date(Date.UTC(shifted.period.year, shifted.period.month, 5, 9));
  shifted.emitter.enterpriseApenCode = null;
  shifted.establishment.nafCode = null;
  return shifted;
}
const computed = (...args: Parameters<typeof computedDsnFixture>) => {
  const [gross, hours, complementary, organization, executive, overrides, metadata] = args;
  return in2027(computedDsnFixture(gross, hours, complementary, organization, executive, overrides, metadata, "P27V01"));
};
const monthly = (name: string, input: DsnP26CompleteInput) => accept(name, buildDsnP26V01Complete(input));

const single = in2027(mappedDsnFixture());
accept("precontrole-identite-pas", buildDsnP26V01Monthly(single));
const content = buildDsnP26V01Complete(single);
accept("salarie-unique", content);

for (const [label, gross, hours] of [["bulletin-2500", 2500, 151.67], ["bulletin-6000-cet-148", 6000, 151.67], ["bulletin-temps-partiel", 1800, 121.33], ["bulletin-droits-chomage-18000", 18000, 151.67]] as const) {
  monthly(label, computed(gross, hours));
}
monthly("bulletin-complementaires", computed(6000, 151.67, true));
monthly("bulletin-cadre-seuil-50", computed(3000, 151.67, true, { headcount: 50 }, true));
monthly("bulletin-39h", computed(3000, 169, false, undefined, false, {
  pay: { monthlyBaseSalary: 3000, contractMonthlyHours: 169, structuralOvertimeMonthlyHours: 17.33, structuralOvertimeRate: 0.25, schedule: [7.8, 7.8, 7.8, 7.8, 7.8, 0, 0] },
}));
monthly("bulletin-hs", computed(2500, 151.67, false, undefined, false, { overtime: { hoursFirstBand: 5 } }));
monthly("bulletin-hc", computed(1800, 121.33, false, undefined, false, { complementaryHours: { hoursWithinTenth: 4 } }));
monthly("bulletin-sans-solde", computed(2500, 151.67, false, undefined, false, {
  absences: [{ id: "unpaid", kind: "UNPAID_LEAVE", start: "2026-01-12", end: "2026-01-16" }],
}));
for (const kind of ["SICK_LEAVE", "WORK_ACCIDENT"] as const) {
  const accident = kind === "WORK_ACCIDENT" ? { workAccidentDate: "2026-01-12" } : {};
  monthly(`bulletin-${kind}-subrogation`, computed(2500, 151.67, false, { ijssSubrogation: true }, false,
    { absences: [{ id: "stoppage", kind, start: "2026-01-12", end: "2026-01-16", ijssGrossAmount: 100 }] },
    { stoppage: { ...accident, subrogationStartDate: "2026-01-12", subrogationEndDate: "2026-01-16" } }));
}
monthly("bulletin-cp-maintien", computed(2500, 151.67, false, undefined, false, {
  absences: [{ id: "cp", kind: "PAID_LEAVE", start: "2026-01-12", end: "2026-01-16" }],
  paidLeave: { previousAcquired: 30, previousTaken: 0, currentAcquired: 0, currentTaken: 0, referenceGross: 12000, referenceAcquiredDays: 30 },
}));
monthly("bulletin-entree-12-janvier", computed(2500, 151.67, false, undefined, false, { employee: { id: "employee-test", displayName: "Maxime Dupont", contract: "CDI", executive: false, hireDate: "2026-01-12" } }));
monthly("bulletin-apprenti-50-smic", computed(1100, 151.67, false, undefined, false, {
  employee: { id: "employee-test", displayName: "Lina Apprentie", contract: "APPRENTISSAGE", executive: false, hireDate: "2025-09-01", contractEndDate: "2027-08-31" },
}));
monthly("bulletin-titres-transport-avantages-frais", computed(2500, 151.67, false, undefined, false, {
  mealVouchers: { count: 20, faceValue: 13, employerShare: 0.6 },
  publicTransport: { monthlySubscription: 90.8, employerShare: 0.5 },
  benefitsInKind: [{ code: "BENEFIT_VEHICLE", label: "Avantage en nature véhicule", amount: 180 }],
  expenses: [{ code: "EXPENSE_REAL", label: "Frais sur justificatifs", amount: 42.5 }],
}));

const notice = { conventionSignatureDate: null, dismissalProcedureDate: null, lastWorkedPaidDate: null, transactionPending: false, legalSeveranceAmount: null };
monthly("sortie-rupture-conventionnelle", computed(2500, 151.67, false, undefined, false, {
  employee: { id: "employee-test", displayName: "Maxime Dupont", contract: "CDI", executive: false, hireDate: "2024-01-01", contractEndDate: "2026-01-31" },
  termination: { reason: "RUPTURE_CONVENTIONNELLE", paidLeaveCompensation: { amount: 500 }, severance: { amount: 4000, legalOrConventionalMinimum: 3000, previousYearGross: 30000 },
    dsn: { ...notice, endReasonCode: "043", notificationDate: null, conventionSignatureDate: "2025-12-10", noticeTypeCode: "90", noticeStartDate: null, noticeEndDate: null } },
}));
const cddEnd = computed(2500, 151.67, false, undefined, false, {
  employee: { id: "employee-test", displayName: "Maxime Dupont", contract: "CDD", executive: false, hireDate: "2025-11-01", contractEndDate: "2026-01-31", plannedContractDays: 92 },
  termination: { reason: "FIN_CDD", paidLeaveCompensation: { amount: 400 }, cddEndAllowance: { amount: 600 },
    dsn: { ...notice, endReasonCode: "031", notificationDate: null, noticeTypeCode: "90", noticeStartDate: null, noticeEndDate: null } },
});
cddEnd.employees[0].contract.fixedTermReasonCode = "02"; // Cas synthétique : accroissement temporaire d'activité.
monthly("sortie-fin-cdd", cddEnd);
monthly("bulletin-13e-mois", computed(2500, 151.67, false, undefined, false, {
  bonuses: [{ code: "YEAR_END_BONUS", label: "13e mois", amount: 2500, excludedFromPaidLeaveBase: true, dsn: { type: "027", attachmentStart: "2025-01-01", attachmentEnd: "2025-12-31" } }],
}));

// Signalements d'arrêt et de reprise constitués en 2027 (arrêt commencé fin décembre 2026).
for (const [reason, subrogation, nature] of [["01", false, "04"], ["01", true, "04"], ["06", true, "04"], ["01", false, "05"]] as const) {
  const event = workEventFixture(reason, subrogation, nature);
  const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  event.fileDate = new Date("2027-01-04T09:00:00.000Z");
  event.stoppage = {
    ...event.stoppage,
    startDate: day("2026-12-28"), lastDayWorked: day(reason === "06" ? "2026-12-28" : "2026-12-27"), expectedEndDate: day("2027-01-15"),
    ...(reason === "06" ? { accidentDate: day("2026-12-28") } : {}),
    ...(subrogation ? { subrogationStartDate: day("2026-12-28"), subrogationEndDate: day("2027-01-31") } : {}),
    ...(nature === "05" ? { recoveryDate: day("2027-01-03"), recoveryReasonCode: "01" as const } : {}),
  };
  const name = `signalement-${nature === "04" ? "arret" : "reprise"}-${reason}-${subrogation ? "subroge" : "direct"}`;
  accept(name, buildDsnP26WorkEvent(event));
}

runner.expectRejected("temoin-invalide", content.replace(/^S21\.G00\.71\.002,.*\r\n/m, ""));
console.log(`Dsn-Val 2027.1.0.6 : ${runner.accepted()} fixtures P27V01 acceptées sans anomalie ; témoin invalide refusé.`);
console.log(`Rapports : ${runner.output}`);
