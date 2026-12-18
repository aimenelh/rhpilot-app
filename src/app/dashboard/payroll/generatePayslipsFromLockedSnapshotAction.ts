"use server";

import { parseIsoDateOnly } from "@/lib/dateOnly";
import { assertLockedPaymentDate, payrollPeriodBlocker } from "@/lib/payroll/bulletin/coverage";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generatePayslipPdf,
  PayslipPdfPrerequisiteError,
  type PayslipPdfPaidLeave,
} from "@/lib/payroll/payslip-pdf";
import { readPayslipDocument, storePayslipDocument } from "@/lib/payroll/payslip-storage";
import { resolveLockedAnnualCumuls } from "@/lib/payroll/payroll-history";
import { assertPayrollOutputConsistency } from "@/lib/payroll/payroll-output-consistency";
import { bulletinFromSnapshot } from "@/lib/payroll/bulletin/prior-state";
import { BulletinPdfPrerequisiteError, renderBulletinPdf } from "@/lib/payroll/bulletin/pdf";
import { PAS_DEFAULT_GRIDS, pasBracketRate, valueAt } from "@/lib/payroll/bulletin/params";
import type { PayslipResult } from "@/lib/payroll/bulletin/types";
import { getPayrollMembership } from "@/lib/payrollAccess";
import { userFacingError } from "@/lib/userFacingError";

export type PayrollPayslipGenerationFormState = { error: string } | undefined;

type SnapshotContribution = {
  code?: unknown;
  label?: unknown;
  sourceRule?: unknown;
  side?: unknown;
  amount?: unknown;
  baseAmount?: unknown;
  rate?: unknown;
};

type Snapshot = {
  inputs?: { paymentDate?: string };
  profile?: {
    id?: unknown;
    monthlyHours?: unknown;
    classificationLabel?: unknown;
    classificationCode?: unknown;
    collectiveAgreementId?: unknown;
    baseSalaryCents?: unknown;
    coefficient?: unknown;
    seniorityDate?: unknown;
  };
  variables?: Array<{ code?: unknown; label?: unknown; amount?: unknown; unit?: unknown; source?: unknown }>;
  variableTreatments?: Array<{ code?: unknown; grossDelta?: unknown; netAdjustment?: unknown; kind?: unknown }>;
  validatedAbsences?: Array<{
    absenceId?: unknown;
    type?: unknown;
    startDate?: unknown;
    endDate?: unknown;
    payrollImpactStatus?: unknown;
  }>;
  absenceGrossImpacts?: Array<{
    absenceId?: unknown;
    absenceType?: unknown;
    absenceDays?: unknown;
    grossDelta?: unknown;
    derivedVariableCode?: unknown;
    derivedVariableLabel?: unknown;
  }>;
  ruleSource?: { sourceName?: unknown };
  withholdingTax?: {
    status?: unknown;
    rate?: unknown;
    amount?: unknown;
    validFrom?: unknown;
    validUntil?: unknown;
    source?: unknown;
    sourceReference?: unknown;
  };
  socialEngine?: {
    modelVersion?: unknown;
    grossAmount?: unknown;
    employeeContributions?: unknown;
    employerContributions?: unknown;
    netBeforeTax?: unknown;
    netTaxableAmount?: unknown;
    netSocialAmount?: unknown;
    employerCost?: unknown;
    contributionDetails?: SnapshotContribution[];
  };
  payable?: {
    socialNetBeforeTax?: unknown;
    postSocialAdjustment?: unknown;
    netBeforeTax?: unknown;
    withholdingTax?: unknown;
    netPaid?: unknown;
  };
};

type LockedContribution = {
  code: string;
  label: string;
  side: "EMPLOYEE" | "EMPLOYER";
  amount: number;
  baseAmount: number | null;
  rate: number | null;
  sourceRule: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSnapshot(value: unknown): Snapshot {
  return isRecord(value) ? (value as Snapshot) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function assertClose(label: string, expected: number, actual: number): void {
  if (!Number.isFinite(expected) || !Number.isFinite(actual) || Math.abs(expected - actual) > 0.01) {
    throw new Error(`Génération bloquée : ${label} ne correspond pas au calcul verrouillé.`);
  }
}

function toDisplayName(value: string): string {
  return value
    .trim()
    .split(/(\s|-)/)
    .map((part) =>
      part === " " || part === "-"
        ? part
        : part.charAt(0).toLocaleUpperCase("fr-FR") + part.slice(1).toLocaleLowerCase("fr-FR"),
    )
    .join("");
}

const CLASSIFICATION_CODE_LABELS: Record<string, string> = {
  CADRE: "Cadre",
  AGENT_DE_MAITRISE: "Agent de maîtrise",
  EMPLOYE: "Employé",
  OUVRIER: "Ouvrier",
  AUTRE: "Autre",
};

function toDisplayClassification(label: string | null, code: string | null): string {
  if (label?.trim()) return label.trim();
  if (!code) return "";
  return CLASSIFICATION_CODE_LABELS[code] ?? toDisplayName(code.replace(/_/g, " "));
}

function formatSeniority(reference: Date, asOf: Date): string {
  if (Number.isNaN(reference.getTime()) || Number.isNaN(asOf.getTime()) || reference > asOf) return "";
  let years = asOf.getUTCFullYear() - reference.getUTCFullYear();
  let months = asOf.getUTCMonth() - reference.getUTCMonth();
  if (asOf.getUTCDate() < reference.getUTCDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} an${years > 1 ? "s" : ""}`);
  if (months > 0 || years === 0) parts.push(`${months} mois`);
  return parts.join(" ");
}

function buildPaidLeaveSummary(snapshot: Snapshot): PayslipPdfPaidLeave | undefined {
  const leaves = (snapshot.validatedAbsences ?? []).filter((absence) => asString(absence.type) === "PAID_LEAVE");
  if (leaves.length === 0) return undefined;

  const ids = new Set(leaves.map((absence) => asString(absence.absenceId)).filter(Boolean));
  const daysTaken = (snapshot.absenceGrossImpacts ?? [])
    .filter((impact) => ids.has(asString(impact.absenceId)))
    .reduce((sum, impact) => {
      const days = asNumber(impact.absenceDays);
      return sum + (Number.isFinite(days) ? days : 0);
    }, 0);
  const indemnity = (snapshot.variables ?? [])
    .filter((variable) => asString(variable.code) === "PAID_LEAVE_INDEMNITY")
    .reduce((sum, variable) => {
      const amount = asNumber(variable.amount);
      return sum + (Number.isFinite(amount) ? amount : 0);
    }, 0);
  const leaveDates = leaves
    .map((absence) => {
      const start = asString(absence.startDate).slice(0, 10);
      const end = asString(absence.endDate).slice(0, 10);
      return start && end ? (start === end ? start : `${start} au ${end}`) : "";
    })
    .filter(Boolean)
    .join(" ; ");

  return {
    ...(leaveDates ? { leaveDates } : {}),
    ...(daysTaken > 0 ? { daysTaken: roundMoney(daysTaken), taken: roundMoney(daysTaken) } : {}),
    ...(indemnity > 0 ? { indemnity: roundMoney(indemnity) } : {}),
  };
}

function buildGrossVariableRows(snapshot: Snapshot): Array<{ label: string; amount: number }> {
  const labelsByCode = new Map<string, string>();
  for (const variable of snapshot.variables ?? []) {
    const code = asString(variable.code);
    if (code && !labelsByCode.has(code)) labelsByCode.set(code, asString(variable.label) || code);
  }

  const rows: Array<{ label: string; amount: number }> = [];
  for (const treatment of snapshot.variableTreatments ?? []) {
    const amount = asNumber(treatment.grossDelta);
    if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) continue;
    const code = asString(treatment.code);
    rows.push({ label: labelsByCode.get(code) ?? code ?? "Élément de paie", amount: roundMoney(amount) });
  }
  for (const impact of snapshot.absenceGrossImpacts ?? []) {
    const amount = asNumber(impact.grossDelta);
    if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) continue;
    rows.push({
      label: asString(impact.derivedVariableLabel) || asString(impact.absenceType) || "Absence",
      amount: roundMoney(amount),
    });
  }
  return rows;
}

function buildNetAdjustmentRows(snapshot: Snapshot): Array<{ label: string; amount: number }> {
  const labelsByCode = new Map<string, string>();
  for (const variable of snapshot.variables ?? []) {
    const code = asString(variable.code);
    if (code && !labelsByCode.has(code)) labelsByCode.set(code, asString(variable.label) || code);
  }

  const rows = (snapshot.variableTreatments ?? []).flatMap((treatment) => {
    const amount = asNumber(treatment.netAdjustment);
    if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) return [];
    const code = asString(treatment.code);
    return [{ label: labelsByCode.get(code) ?? (code || "Ajustement net"), amount: roundMoney(amount) }];
  });

  const expected = asNumber(snapshot.payable?.postSocialAdjustment);
  const actual = roundMoney(rows.reduce((sum, row) => sum + row.amount, 0));
  if (!Number.isFinite(expected)) {
    throw new Error("Génération bloquée : l’ajustement net total n’est pas enregistré dans le calcul verrouillé.");
  }
  assertClose("le total des ajustements nets", expected, actual);
  return rows;
}

function normalizeLockedContributions(snapshot: Snapshot): LockedContribution[] {
  const details = snapshot.socialEngine?.contributionDetails;
  if (!Array.isArray(details)) {
    throw new Error("Génération bloquée : le calcul verrouillé ne contient pas le détail des cotisations.");
  }

  return details.flatMap((detail): LockedContribution[] => {
    const code = asString(detail.code).trim();
    const label = asString(detail.label).trim();
    const side = detail.side === "EMPLOYEE" ? "EMPLOYEE" : detail.side === "EMPLOYER" ? "EMPLOYER" : null;
    const amount = asNumber(detail.amount);
    const baseAmount = detail.baseAmount === null ? null : asNumber(detail.baseAmount);
    const rate = detail.rate === null ? null : asNumber(detail.rate);

    if (!code || !label || !side || !Number.isFinite(amount)) {
      throw new Error("Génération bloquée : une ligne de cotisation du calcul verrouillé est incomplète.");
    }
    if (detail.baseAmount === undefined || detail.rate === undefined) {
      throw new Error(`Génération bloquée : assiette ou taux absent pour la cotisation ${label}.`);
    }
    if (baseAmount !== null && (!Number.isFinite(baseAmount) || baseAmount < 0)) {
      throw new Error(`Génération bloquée : assiette invalide pour la cotisation ${label}.`);
    }
    if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 1)) {
      throw new Error(`Génération bloquée : taux invalide pour la cotisation ${label}.`);
    }
    if (Math.abs(amount) < 0.005) return [];

    return [{
      code,
      label,
      side,
      amount: roundMoney(amount),
      baseAmount: baseAmount === null ? null : roundMoney(baseAmount),
      rate,
      sourceRule: asString(detail.sourceRule),
    }];
  });
}

function reconcileLockedSnapshot(input: {
  snapshot: Snapshot;
  calculation: {
    grossAmount: unknown;
    employeeContributions: unknown;
    employerContributions: unknown;
    netBeforeTax: unknown;
    withholdingTax: unknown;
    netPaid: unknown;
    netTaxableAmount: unknown;
    netSocialAmount: unknown;
  };
}): {
  contributionDetails: LockedContribution[];
  withholdingTaxRate: number;
  modelVersion: string;
  employerCost: number;
} {
  const { snapshot, calculation } = input;
  const gross = Number(calculation.grossAmount);
  const employeeContributions = Number(calculation.employeeContributions);
  const employerContributions = Number(calculation.employerContributions);
  const netBeforeTax = Number(calculation.netBeforeTax);
  const withholdingTax = Number(calculation.withholdingTax);
  const netPaid = Number(calculation.netPaid);
  const netTaxable = Number(calculation.netTaxableAmount);
  const netSocial = Number(calculation.netSocialAmount);

  assertPayrollOutputConsistency({
    grossAmount: gross,
    employeeContributions,
    employerContributions,
    netBeforeTax,
    netTaxableAmount: netTaxable,
    netSocialAmount: netSocial,
    withholdingTax,
    netPaid,
  });

  assertClose("le brut du détail figé", gross, asNumber(snapshot.socialEngine?.grossAmount));
  assertClose("les cotisations salariales du détail figé", employeeContributions, asNumber(snapshot.socialEngine?.employeeContributions));
  assertClose("les cotisations patronales du détail figé", employerContributions, asNumber(snapshot.socialEngine?.employerContributions));
  assertClose("le net imposable du détail figé", netTaxable, asNumber(snapshot.socialEngine?.netTaxableAmount));
  assertClose("le montant net social du détail figé", netSocial, asNumber(snapshot.socialEngine?.netSocialAmount));
  assertClose("le net avant impôt du détail figé", netBeforeTax, asNumber(snapshot.payable?.netBeforeTax));
  assertClose("le PAS du détail figé", withholdingTax, asNumber(snapshot.payable?.withholdingTax));
  assertClose("le PAS historisé", withholdingTax, asNumber(snapshot.withholdingTax?.amount));
  assertClose("le net payé du détail figé", netPaid, asNumber(snapshot.payable?.netPaid));

  const socialNetBeforeTax = asNumber(snapshot.payable?.socialNetBeforeTax);
  const postSocialAdjustment = asNumber(snapshot.payable?.postSocialAdjustment);
  assertClose("la recomposition du net avant impôt", netBeforeTax, roundMoney(socialNetBeforeTax + postSocialAdjustment));

  const contributionDetails = normalizeLockedContributions(snapshot);
  const employeeTotal = roundMoney(
    contributionDetails
      .filter((detail) => detail.side === "EMPLOYEE")
      .reduce((sum, detail) => sum + detail.amount, 0),
  );
  const employerTotal = roundMoney(
    contributionDetails
      .filter((detail) => detail.side === "EMPLOYER")
      .reduce((sum, detail) => sum + detail.amount, 0),
  );
  assertClose("le total des lignes salariales", employeeContributions, employeeTotal);
  assertClose("le total des lignes patronales", employerContributions, employerTotal);

  const withholdingTaxRate = asNumber(snapshot.withholdingTax?.rate);
  if (!Number.isFinite(withholdingTaxRate) || withholdingTaxRate < 0 || withholdingTaxRate > 1) {
    throw new Error("Génération bloquée : le taux de prélèvement à la source du calcul verrouillé est invalide.");
  }

  const modelVersion = asString(snapshot.socialEngine?.modelVersion).trim();
  if (!modelVersion) {
    throw new Error("Génération bloquée : la version du moteur social n’est pas enregistrée dans le calcul verrouillé.");
  }

  const lockedEmployerCost = asNumber(snapshot.socialEngine?.employerCost);
  const employerCost = Number.isFinite(lockedEmployerCost)
    ? lockedEmployerCost
    : roundMoney(gross + employerContributions);
  if (!Number.isFinite(employerCost) || employerCost < gross) {
    throw new Error("Génération bloquée : le coût employeur du calcul verrouillé est invalide.");
  }

  return { contributionDetails, withholdingTaxRate, modelVersion, employerCost };
}

/** Contrôle qu'un bulletin détaillé verrouillé correspond toujours aux totaux enregistrés et à la date de paiement. */
function reconcileBulletin(bulletin: PayslipResult, calculation: { grossAmount: unknown; employeeContributions: unknown; employerContributions: unknown; netBeforeTax: unknown; withholdingTax: unknown; netPaid: unknown; netTaxableAmount: unknown; netSocialAmount: unknown }, paymentDate: string, territory: "METROPOLE" | "ANTILLES_REUNION" | "GUYANE_MAYOTTE" = "METROPOLE"): void {
  const totals = bulletin.totals;
  assertClose("le brut", Number(calculation.grossAmount), totals.grossTotal);
  assertClose("les cotisations salariales", Number(calculation.employeeContributions), totals.employeeContributions);
  assertClose("les cotisations patronales", Number(calculation.employerContributions), totals.employerContributions);
  assertClose("le net avant impôt", Number(calculation.netBeforeTax), totals.netBeforeTax);
  assertClose("le prélèvement à la source", Number(calculation.withholdingTax), totals.withholdingTax);
  assertClose("le net payé", Number(calculation.netPaid), totals.netPaid);
  assertClose("le net imposable", Number(calculation.netTaxableAmount), totals.netTaxable);
  assertClose("le montant net social", Number(calculation.netSocialAmount), totals.netSocial);
  if (bulletin.withholding.mode === "DEFAULT_GRID" && bulletin.period.paymentDate !== paymentDate) {
    const grid = valueAt(PAS_DEFAULT_GRIDS, new Date(`${paymentDate}T00:00:00.000Z`), "grille de taux par défaut du prélèvement à la source");
    const rate = pasBracketRate(grid.value[territory], bulletin.withholding.base);
    if (Math.abs(rate - bulletin.withholding.rate) > 1e-9) {
      throw new Error(`Génération bloquée : ${bulletin.employee.displayName} relève de la grille de taux par défaut, qui change avec la date de paiement choisie. Rouvrez la période et recalculez-la avec cette date de paiement.`);
    }
  }
}

export async function generatePayslipsFromLockedSnapshotAction(
  _prevState: PayrollPayslipGenerationFormState,
  formData: FormData,
): Promise<PayrollPayslipGenerationFormState> {
  const membership = await getPayrollMembership();
  const user = await getCurrentUser();
  if (!membership || !user) return { error: "Session expirée, veuillez recharger la page." };
  if (!["OWNER", "ADMIN"].includes(membership.accessRole)) {
    return { error: "Seuls les administrateurs peuvent générer les bulletins de paie." };
  }

  const periodId = String(formData.get("periodId") ?? "").trim();
  if (!periodId) return { error: "La période de paie est obligatoire." };

  const period = await prisma.payrollPeriod.findFirst({
    where: { id: periodId, organizationId: membership.organizationId },
    select: { id: true, year: true, month: true, status: true, paymentDate: true, updatedAt: true },
  });
  if (!period) return { error: "Période de paie introuvable." };
  if (period.status !== "LOCKED") {
    return { error: "Les bulletins ne peuvent être générés qu'après verrouillage de la période." };
  }
  const blocker = payrollPeriodBlocker(period);
  if (blocker) return { error: blocker };
  const existingDate = period.paymentDate?.toISOString().slice(0, 10);
  const paymentDate = String(formData.get("paymentDate") ?? existingDate ?? "").trim();
  const paidOn = parseIsoDateOnly(paymentDate);
  if (!paidOn) return { error: "Indiquez une date de paiement valide." };
  // Anciennes clôtures sans date de versement : seul le jour peut encore être précisé.
  if (existingDate ? paymentDate !== existingDate :
    paidOn.getUTCFullYear() !== period.year || paidOn.getUTCMonth() + 1 !== period.month) {
    return { error: "Le versement diffère du calcul verrouillé. Rouvrez le mois et recalculez la paie avec la nouvelle date." };
  }

  const calculations = await prisma.payrollCalculation.findMany({
    where: { organizationId: membership.organizationId, payrollPeriodId: period.id },
    select: {
      id: true,
      employeeId: true,
      calculationSnapshot: true,
      grossAmount: true,
      employeeContributions: true,
      employerContributions: true,
      netBeforeTax: true,
      withholdingTax: true,
      netPaid: true,
      netTaxableAmount: true,
      netSocialAmount: true,
    },
  });
  if (calculations.length === 0) return { error: "Aucun calcul verrouillé n'est disponible pour cette période." };
  if (calculations.some((calculation) => calculation.calculationSnapshot === null)) {
    return { error: "Génération impossible : le détail d’un calcul verrouillé est manquant." };
  }

  const employeeIds = calculations.map((calculation) => calculation.employeeId);
  const [organization, employees, profiles, agreements, existingPayslips] = await Promise.all([
    prisma.organization.findFirst({
      where: { id: membership.organizationId, deletedAt: null },
      select: {
        id: true,
        name: true,
        siret: true,
        collectiveAgreementId: true,
        payrollAddress: true,
        payrollPostalCode: true,
        payrollCity: true,
        payrollNafCode: true,
        payrollUrssafReference: true,
      },
    }),
    prisma.employee.findMany({
      where: { organizationId: membership.organizationId, id: { in: employeeIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        position: true,
        hireDate: true,
        contractEndDate: true,
        isDemoData: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.payrollProfile.findMany({
      where: { organizationId: membership.organizationId, employeeId: { in: employeeIds } },
      select: {
        id: true,
        employeeId: true,
        monthlyHours: true,
        classificationCode: true,
        classificationLabel: true,
        employeeAddress: true,
        collectiveAgreementId: true,
        baseSalaryCents: true,
        coefficient: true,
        seniorityDate: true,
        effectiveFrom: true,
      },
      orderBy: { effectiveFrom: "desc" },
    }),
    prisma.collectiveAgreement.findMany({ select: { id: true, name: true, idcc: true } }),
    prisma.payslip.findMany({
      where: { organizationId: membership.organizationId, payrollPeriodId: period.id },
      select: { id: true, employeeId: true, documentStatus: true, storageKey: true, publishedAt: true, updatedAt: true },
    }),
  ]);

  if (!organization) return { error: "Organisation introuvable." };
  if (employees.length !== calculations.length) {
    return { error: "Génération impossible : un salarié du calcul verrouillé n'existe plus dans l'organisation." };
  }

  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const latestProfileByEmployee = new Map<string, (typeof profiles)[number]>();
  for (const profile of profiles) {
    if (!latestProfileByEmployee.has(profile.employeeId)) latestProfileByEmployee.set(profile.employeeId, profile);
  }
  const agreementById = new Map(agreements.map((agreement) => [agreement.id, agreement]));
  const payslipByEmployee = new Map(existingPayslips.map((payslip) => [payslip.employeeId, payslip]));
  const periodEnd = new Date(Date.UTC(period.year, period.month, 0, 12, 0, 0, 0));
  if (existingPayslips.some((p) => p.publishedAt || p.documentStatus === "PUBLISHED")) {
    return { error: "Des bulletins ont déjà été remis. Téléchargez les originaux depuis le mois clôturé." };
  }
  const documents: Array<{ calculationId: string; employeeId: string; storageKey: string }> = [];
  const employerAddress = [
    organization.payrollAddress,
    [organization.payrollPostalCode, organization.payrollCity].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  const modelVersions = new Set<string>();

  try {
    for (const calculation of calculations) {
      const employee = employeeById.get(calculation.employeeId);
      if (!employee) throw new Error("Génération impossible : salarié verrouillé introuvable.");

      const snapshot = normalizeSnapshot(calculation.calculationSnapshot);
      const bulletin = bulletinFromSnapshot(calculation.calculationSnapshot);
      if (bulletin) {
        assertLockedPaymentDate(bulletin.period.paymentDate, paymentDate, snapshot.inputs?.paymentDate);
        if (bulletin.withholding.mode === "PERSONALIZED") {
          const start = asString(snapshot.withholdingTax?.validFrom).slice(0, 10);
          const end = asString(snapshot.withholdingTax?.validUntil).slice(0, 10);
          if (!parseIsoDateOnly(start) || paymentDate < start || (end && (!parseIsoDateOnly(end) || paymentDate > end))) {
            throw new Error("Le taux de prélèvement enregistré ne couvre pas la date de paiement. Vérifiez le taux puis recalculez la paie.");
          }
        }
        reconcileBulletin(bulletin, calculation, paymentDate);
        modelVersions.add(bulletin.engineVersion);
        const lockedProfileId = asString(snapshot.profile?.id);
        const profile = (lockedProfileId ? profileById.get(lockedProfileId) : undefined) ?? latestProfileByEmployee.get(employee.id);
        if (!profile) return { error: `Données de bulletin incomplètes pour ${employee.firstName} ${employee.lastName}.` };
        const existing = payslipByEmployee.get(employee.id);
        if (!employee.isDemoData && existing?.documentStatus === "GENERATED" && existing.storageKey) {
          try {
            readPayslipDocument(existing.storageKey);
            continue;
          } catch {
            // Le fichier stocké est indisponible : il est reconstruit depuis le calcul verrouillé.
          }
        }
        const agreementId = asString(snapshot.profile?.collectiveAgreementId) || profile.collectiveAgreementId || organization.collectiveAgreementId || null;
        const agreement = agreementId ? agreementById.get(agreementId) : null;
        const classificationLabel = asString(snapshot.profile?.classificationLabel) || profile.classificationLabel;
        const classificationCode = asString(snapshot.profile?.classificationCode) || profile.classificationCode;
        const coefficient = asString(snapshot.profile?.coefficient) || profile.coefficient || undefined;
        const pdf = await renderBulletinPdf({
          result: bulletin,
          employer: { name: organization.name, address: employerAddress, siret: organization.siret ?? "", nafCode: organization.payrollNafCode ?? "", urssafReference: organization.payrollUrssafReference ?? "" },
          employee: {
            name: `${toDisplayName(employee.firstName)} ${toDisplayName(employee.lastName)}`.trim(),
            address: profile.employeeAddress ?? "",
            position: employee.position ?? "",
            classification: toDisplayClassification(classificationLabel, classificationCode),
            ...(coefficient ? { coefficient } : {}),
            hireDate: employee.hireDate.toISOString().slice(0, 10),
            seniority: formatSeniority(profile.seniorityDate ?? employee.hireDate, periodEnd),
            exitDate: employee.contractEndDate && employee.contractEndDate.toISOString().slice(0, 10) <= bulletin.period.last ? employee.contractEndDate.toISOString().slice(0, 10) : null,
          },
          collectiveAgreement: agreement ? `${agreement.name} (IDCC ${agreement.idcc})` : "Code du travail",
          paymentDate,
          contractMonthlyHours: asNumber(snapshot.profile?.monthlyHours ?? profile.monthlyHours),
        });
        documents.push({ calculationId: calculation.id, employeeId: employee.id, storageKey: storePayslipDocument(pdf).storageKey });
        continue;
      }
      // Ancien moteur : son bulletin suit le modèle adapté, admis seulement jusqu'au 31 décembre 2026
      // (arrêté du 31 janvier 2023 modifié par l'arrêté du 11 août 2025).
      if (paymentDate >= "2027-01-01") {
        return { error: `Le calcul de ${employee.firstName} ${employee.lastName} provient de l'ancien moteur de paie, dont le bulletin ne suit pas le modèle obligatoire depuis le 1er janvier 2027. Relancez le calcul de la période pour éditer le bulletin.` };
      }
      const locked = reconcileLockedSnapshot({ snapshot, calculation });
      modelVersions.add(locked.modelVersion);

      const lockedProfileId = asString(snapshot.profile?.id);
      const profile = (lockedProfileId ? profileById.get(lockedProfileId) : undefined) ?? latestProfileByEmployee.get(employee.id);
      if (!profile) {
        return { error: `Données de bulletin incomplètes pour ${employee.firstName} ${employee.lastName}.` };
      }

      const existing = payslipByEmployee.get(employee.id);
      if (!employee.isDemoData && existing?.documentStatus === "GENERATED" && existing.storageKey) {
        try {
          readPayslipDocument(existing.storageKey);
          continue;
        } catch {
          // The stored file is unavailable: rebuild it from the locked snapshot.
        }
      }

      const agreementId =
        asString(snapshot.profile?.collectiveAgreementId) ||
        profile.collectiveAgreementId ||
        organization.collectiveAgreementId ||
        null;
      const agreement = agreementId ? agreementById.get(agreementId) : null;
      const priorCumuls = await resolveLockedAnnualCumuls({
        organizationId: membership.organizationId,
        employeeId: employee.id,
        year: period.year,
        beforeMonth: period.month,
      });
      const annualCumuls = {
        gross: roundMoney(priorCumuls.grossAmount + Number(calculation.grossAmount)),
        netTaxable: roundMoney(priorCumuls.netTaxableAmount + Number(calculation.netTaxableAmount)),
        netSocial: roundMoney(priorCumuls.netSocialAmount + Number(calculation.netSocialAmount)),
        withholdingTax: roundMoney(priorCumuls.withholdingTax + Number(calculation.withholdingTax)),
        netPaid: roundMoney(priorCumuls.netPaid + Number(calculation.netPaid)),
      };

      const snapshotBaseSalaryCents = asNumber(snapshot.profile?.baseSalaryCents);
      const baseGross = Number.isFinite(snapshotBaseSalaryCents) && snapshotBaseSalaryCents >= 0
        ? snapshotBaseSalaryCents / 100
        : (profile.baseSalaryCents ?? Math.round(Number(calculation.grossAmount) * 100)) / 100;
      const classificationLabel = asString(snapshot.profile?.classificationLabel) || profile.classificationLabel;
      const classificationCode = asString(snapshot.profile?.classificationCode) || profile.classificationCode;
      const coefficient = asString(snapshot.profile?.coefficient) || profile.coefficient || undefined;
      const source =
        asString(snapshot.ruleSource?.sourceName).trim() ||
        `Publicodes modèle social ${locked.modelVersion}`;
      const seniorityReference = profile.seniorityDate ?? employee.hireDate;

      const pdf = await generatePayslipPdf({
        employer: {
          name: organization.name,
          address: employerAddress,
          siret: organization.siret ?? "",
          nafCode: organization.payrollNafCode ?? "",
          urssafReference: organization.payrollUrssafReference ?? "",
        },
        employee: {
          name: `${toDisplayName(employee.firstName)} ${toDisplayName(employee.lastName)}`.trim(),
          address: profile.employeeAddress ?? "",
          position: employee.position ?? "",
          classification: toDisplayClassification(classificationLabel, classificationCode),
          ...(coefficient ? { coefficient } : {}),
          hireDate: employee.hireDate.toISOString().slice(0, 10),
          seniority: formatSeniority(seniorityReference, periodEnd),
        },
        period: {
          year: period.year,
          month: period.month,
          paymentDate,
          hours: asNumber(snapshot.profile?.monthlyHours ?? profile.monthlyHours),
        },
        salary: {
          baseGross,
          variables: buildGrossVariableRows(snapshot),
          netAdjustments: buildNetAdjustmentRows(snapshot),
          gross: Number(calculation.grossAmount),
          employeeContributions: Number(calculation.employeeContributions),
          employerContributions: Number(calculation.employerContributions),
          netBeforeTax: Number(calculation.netBeforeTax),
          netTaxable: Number(calculation.netTaxableAmount),
          withholdingTaxRate: locked.withholdingTaxRate,
          withholdingTax: Number(calculation.withholdingTax),
          netPaid: Number(calculation.netPaid),
          netSocial: Number(calculation.netSocialAmount),
          totalEmployerCost: locked.employerCost,
        },
        contributions: locked.contributionDetails,
        collectiveAgreement: agreement ? `${agreement.name} (IDCC ${agreement.idcc})` : "Code du travail",
        source,
        paidLeave: buildPaidLeaveSummary(snapshot),
        annualCumuls,
      });

      documents.push({ calculationId: calculation.id, employeeId: employee.id, storageKey: storePayslipDocument(pdf).storageKey });
    }

    // Tous les PDF doivent être prêts avant la première écriture. Une publication
    // ou une réouverture concurrente annule la transaction sans détruire un original.
    const organizationId = membership.organizationId;
    await prisma.$transaction(async (tx) => {
      const current = await tx.payrollPeriod.updateMany({
        where: { id: period.id, organizationId, status: "LOCKED", updatedAt: period.updatedAt },
        data: { paymentDate: paidOn },
      });
      if (current.count !== 1) throw new Error("Le mois a changé. Rechargez la page avant de générer les bulletins.");
      const generatedAt = new Date();
      for (const document of documents) {
        const previous = payslipByEmployee.get(document.employeeId);
        const data = { documentStatus: "GENERATED", storageKey: document.storageKey, generatedAt };
        if (previous) {
          const saved = await tx.payslip.updateMany({
            where: {
              id: previous.id, calculationId: document.calculationId, organizationId, payrollPeriodId: period.id,
              documentStatus: { not: "PUBLISHED" }, publishedAt: null, updatedAt: previous.updatedAt,
            },
            data,
          });
          if (saved.count !== 1) throw new Error("Un bulletin a changé ou a déjà été remis. Rechargez le mois.");
        } else {
          await tx.payslip.create({ data: {
            id: randomUUID(), organizationId, payrollPeriodId: period.id,
            employeeId: document.employeeId, calculationId: document.calculationId, ...data,
          } });
        }
      }
      await tx.auditLog.create({ data: {
        id: randomUUID(), organizationId, actorUserId: user.id, action: "payroll.payslips.generated",
        entityType: "PayrollPeriod", entityId: period.id,
        metadata: {
          year: period.year, month: period.month, paymentDate, employeeCount: calculations.length,
          source: "LOCKED_CALCULATION_SNAPSHOT", socialModelVersions: Array.from(modelVersions).sort(),
        },
      } });
    }, { timeout: 30000 });
  } catch (error) {
    if (error instanceof PayslipPdfPrerequisiteError || error instanceof BulletinPdfPrerequisiteError) {
      return { error: `Génération bloquée. Données manquantes : ${error.missing.join(", ")}.` };
    }
    return { error: userFacingError(error, "La génération des bulletins a échoué.") };
  }

  revalidatePath("/dashboard/payroll/dsn");
  revalidatePath(`/dashboard/payroll/${periodId}`);
  revalidatePath(`/dashboard/payroll/${periodId}/payslips`);
  return undefined;
}
