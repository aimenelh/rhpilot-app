"use server";

import { assertApeCode, dsnDeclaresApeCodes, dsnNormForMonth } from "@/lib/payroll/dsn-norm";
import { normalizeDsnComplementaryAffiliations } from "@/lib/payroll/dsn-complementary-affiliations";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertNirFormat, encryptDsnSensitiveValue } from "@/lib/payroll/dsn-pii";
import { getPayrollMembership } from "@/lib/payrollAccess";
import { userFacingError } from "@/lib/userFacingError";
import { dsnOpsSiret, dsnPaymentIban, dsnPaymentBic } from "@/lib/payroll/dsn-payment-settings";
import { assertDsnWorkAccidentRiskCode } from "@/lib/payroll/dsn-nomenclature";
import { DSN_PREPARED_DIPLOMA_LEVELS, dsnFixedTermReason } from "@/lib/payroll/dsn-fixed-term";
import { parseIsoDateOnly } from "@/lib/dateOnly";

export type DsnFormState = { error?: string; success?: string } | undefined;

const CONTACT_TYPES = new Set(["01", "02", "03", "04", "05", "06", "07", "08", "09", "13", "14", "15", "16"]);
const EU_CLASSIFICATIONS = new Set(["01", "02", "03", "04"]);
const BASE_SCHEME_SUPPLEMENTS = new Set(["01", "02", "03", "99"]);
const FOREIGN_WORKER_CODES = new Set(["01", "02", "03", "99"]);
const EMPLOYMENT_STATUS_CODES = new Set(["01", "02", "03", "04", "06", "07", "08", "09", "10", "11", "12", "99"]);
const MULTIPLICITY_CODES = new Set(["01", "02", "03"]);

function value(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function required(formData: FormData, key: string, label: string): string {
  const result = value(formData, key);
  if (!result) throw new Error(`${label} est obligatoire.`);
  return result;
}

function decimal(formData: FormData, key: string, label: string): number {
  const parsed = Number(value(formData, key).replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`${label} doit être un nombre strictement positif.`);
  return parsed;
}

function code(formData: FormData, key: string, label: string, maxLength = 20): string {
  const result = required(formData, key, label).toUpperCase();
  if (result.length > maxLength || !/^[A-Z0-9.-]+$/.test(result)) throw new Error(`${label} contient un code invalide.`);
  return result;
}

function exactCode(formData: FormData, key: string, label: string, length: number): string {
  const result = code(formData, key, label, length);
  if (result.length !== length) throw new Error(`${label} doit comporter exactement ${length} caractères.`);
  return result;
}

function listedCode(formData: FormData, key: string, label: string, allowed: Set<string>): string {
  const result = exactCode(formData, key, label, 2);
  if (!allowed.has(result)) throw new Error(`${label} n'est pas une valeur DSN prise en charge.`);
  return result;
}

async function adminContext() {
  const membership = await getPayrollMembership();
  const user = await getCurrentUser();
  if (!membership || !user) throw new Error("Session expirée, veuillez recharger la page.");
  if (!["OWNER", "ADMIN"].includes(membership.accessRole)) {
    throw new Error("Seuls les administrateurs peuvent configurer les données DSN.");
  }
  return { membership, user };
}

export async function saveDsnOrganizationSettings(
  _previousState: DsnFormState,
  formData: FormData,
): Promise<DsnFormState> {
  try {
    const { membership, user } = await adminContext();
    const contactName = required(formData, "contactName", "Le nom du contact DSN");
    const contactEmail = required(formData, "contactEmail", "L'adresse e-mail du contact DSN").toLowerCase();
    const contactPhone = required(formData, "contactPhone", "Le téléphone du contact DSN");
    const declaredContactType = listedCode(formData, "declaredContactType", "Le type de contact chez le déclaré", CONTACT_TYPES);
    const rawYear = value(formData, "dsnYear");
    const norm = rawYear ? dsnNormForMonth(Number(rawYear)) : null;
    // Un ancien formulaire sans année reste soumis au contrôle APEN.
    const enterpriseApenCode = norm && !dsnDeclaresApeCodes(norm) ? null : assertApeCode(
      required(formData, "enterpriseApenCode", "Le code APEN de l'entreprise"),
      "le code APEN de l'entreprise", ["NAF_REV2", "NAF_2025"],
    );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw new Error("L'adresse e-mail du contact DSN est invalide.");
    if (!/^[+0-9(). /-]{10,20}$/.test(contactPhone)) throw new Error("Le numéro de téléphone du contact DSN doit comporter entre 10 et 20 caractères autorisés.");

    const urssafSiret = value(formData, "urssafSiret") ? dsnOpsSiret(value(formData, "urssafSiret"), "SIRET Urssaf") : null;
    const retirementSiret = value(formData, "retirementSiret") ? dsnOpsSiret(value(formData, "retirementSiret"), "SIRET de la caisse de retraite") : null;
    if (urssafSiret && urssafSiret === retirementSiret) throw new Error("Les organismes Urssaf et retraite doivent être distincts.");
    const paymentIbanCiphertext = value(formData, "paymentIban") ? encryptDsnSensitiveValue(dsnPaymentIban(value(formData, "paymentIban"))) : null;
    const paymentBic = value(formData, "paymentBic") ? dsnPaymentBic(value(formData, "paymentBic")) : null;
    const subrogationIbanCiphertext = value(formData, "subrogationIban") ? encryptDsnSensitiveValue(dsnPaymentIban(value(formData, "subrogationIban"))) : null;
    const subrogationBic = value(formData, "subrogationBic") ? dsnPaymentBic(value(formData, "subrogationBic")) : null;
    const sepaMandatesConfirmed = value(formData, "sepaMandatesConfirmed") === "1";

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO "dsn_organization_settings"
          ("organizationId", "contactName", "contactEmail", "contactPhone", "declaredContactType", "enterpriseApenCode", "urssafSiret", "retirementSiret", "paymentIbanCiphertext", "paymentBic", "subrogationIbanCiphertext", "subrogationBic", "sepaMandatesConfirmed", "defaultTestMode", "updatedAt")
        VALUES
          (${membership.organizationId}, ${contactName}, ${contactEmail}, ${contactPhone}, ${declaredContactType}, ${enterpriseApenCode}, ${urssafSiret}, ${retirementSiret}, ${paymentIbanCiphertext}, ${paymentBic}, ${subrogationIbanCiphertext}, ${subrogationBic}, ${sepaMandatesConfirmed}, TRUE, CURRENT_TIMESTAMP)
        ON CONFLICT ("organizationId") DO UPDATE SET
          "contactName" = EXCLUDED."contactName",
          "contactEmail" = EXCLUDED."contactEmail",
          "contactPhone" = EXCLUDED."contactPhone",
          "declaredContactType" = EXCLUDED."declaredContactType",
          "enterpriseApenCode" = COALESCE(EXCLUDED."enterpriseApenCode", "dsn_organization_settings"."enterpriseApenCode"),
          "urssafSiret" = EXCLUDED."urssafSiret",
          "retirementSiret" = EXCLUDED."retirementSiret",
          "paymentIbanCiphertext" = COALESCE(EXCLUDED."paymentIbanCiphertext", "dsn_organization_settings"."paymentIbanCiphertext"),
          "paymentBic" = EXCLUDED."paymentBic",
          "subrogationIbanCiphertext" = COALESCE(EXCLUDED."subrogationIbanCiphertext", "dsn_organization_settings"."subrogationIbanCiphertext"),
          "subrogationBic" = EXCLUDED."subrogationBic",
          "sepaMandatesConfirmed" = EXCLUDED."sepaMandatesConfirmed",
          "defaultTestMode" = TRUE,
          "updatedAt" = CURRENT_TIMESTAMP
      `;
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          organizationId: membership.organizationId,
          actorUserId: user.id,
          action: "dsn.organization.settings.updated",
          entityType: "Organization",
          entityId: membership.organizationId,
          metadata: { testModeOnly: true, declaredContactType, normVersion: norm, ...(enterpriseApenCode && { enterpriseApenCode }) },
        },
      });
    });

    revalidatePath("/dashboard/payroll/dsn");
    return { success: "Configuration DSN enregistrée. Pendant la phase pilote, seuls des fichiers d’essai peuvent être produits." };
  } catch (error) {
    return { error: userFacingError(error, "Impossible d'enregistrer la configuration DSN.") };
  }
}

export async function saveDsnEmployeeProfile(
  employeeId: string,
  _previousState: DsnFormState,
  formData: FormData,
): Promise<DsnFormState> {
  try {
    const { membership, user } = await adminContext();
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, organizationId: membership.organizationId },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!employee) throw new Error("Salarié introuvable dans cette organisation.");

    const existing = await prisma.$queryRaw<Array<{ id: string; nirCiphertext: string }>>`
      SELECT "id", "nirCiphertext"
      FROM "dsn_employee_profiles"
      WHERE "organizationId" = ${membership.organizationId} AND "employeeId" = ${employee.id}
      LIMIT 1
    `;
    const nirRaw = value(formData, "nir");
    let nirCiphertext = existing[0]?.nirCiphertext ?? "";
    if (nirRaw) nirCiphertext = encryptDsnSensitiveValue(assertNirFormat(nirRaw));
    if (!nirCiphertext) throw new Error("Le NIR est obligatoire lors de la première configuration DSN du salarié.");

    const birthDateRaw = required(formData, "birthDate", "La date de naissance");
    const birthDate = parseIsoDateOnly(birthDateRaw);
    if (!birthDate) throw new Error("La date de naissance est invalide.");

    const birthPlace = required(formData, "birthPlace", "Le lieu de naissance");
    const birthDepartment = exactCode(formData, "birthDepartment", "Le département de naissance", 2);
    if (!/^(?:0[1-9]|[1-9][0-9]|2A|2B)$/.test(birthDepartment)) throw new Error("Le département de naissance doit être compris entre 01 et 99 ou valoir 2A/2B (98 pour TOM, 99 pour étranger). ");
    const birthCountryCode = exactCode(formData, "birthCountryCode", "Le pays de naissance", 2);
    if (!/^[A-Z]{2}$/.test(birthCountryCode)) throw new Error("Le pays de naissance doit être un code ISO 3166-1 alpha-2.");
    const euClassificationCode = listedCode(formData, "euClassificationCode", "La codification UE", EU_CLASSIFICATIONS);

    const addressLine = required(formData, "addressLine", "L'adresse du salarié");
    const postalCode = required(formData, "postalCode", "Le code postal du salarié");
    if (!/^\d{5}$/.test(postalCode)) throw new Error("Le périmètre DSN actuel accepte uniquement un code postal du système postal français sur 5 chiffres.");
    const city = required(formData, "city", "La ville du salarié");
    const countryCode = value(formData, "countryCode").toUpperCase() || null;
    if (countryCode) throw new Error("Les adresses hors système postal français nécessitent le code de distribution à l’étranger, qui n’est pas encore pris en charge. Le profil DSN ne peut pas être enregistré avec cette adresse.");

    const contractNumber = code(formData, "contractNumber", "Le numéro de contrat", 20);
    if (contractNumber.length < 5) throw new Error("Le numéro de contrat DSN doit comporter au moins 5 caractères.");

    const contractNatureCode = exactCode(formData, "contractNatureCode", "La nature du contrat", 2);
    const publicPolicyCode = exactCode(formData, "publicPolicyCode", "Le dispositif de politique publique", 2);
    const fixedTermReasonCode = dsnFixedTermReason(contractNatureCode, publicPolicyCode, value(formData, "fixedTermReasonCode"));
    const apprenticeship = ["64", "65"].includes(publicPolicyCode);
    const preparedDiplomaLevel = apprenticeship ? value(formData, "preparedDiplomaLevel") : "";
    if (apprenticeship && !DSN_PREPARED_DIPLOMA_LEVELS.some(([level]) => level === preparedDiplomaLevel)) throw new Error("Indiquez le niveau du diplôme préparé par l'apprenti : il est obligatoire dans la DSN.");
    const pcsEsecCode = code(formData, "pcsEsecCode", "Le code PCS-ESE", 6);
    const conventionalStatusCode = exactCode(formData, "conventionalStatusCode", "Le statut conventionnel", 2);
    const retirementStatusCode = exactCode(formData, "retirementStatusCode", "Le statut retraite complémentaire", 2);
    const workUnitCode = exactCode(formData, "workUnitCode", "L'unité de mesure de la quotité", 2);
    const referenceWorkQuota = decimal(formData, "referenceWorkQuota", "La quotité de référence");
    const contractWorkQuota = decimal(formData, "contractWorkQuota", "La quotité du contrat");
    if (["10", "21"].includes(workUnitCode) && (referenceWorkQuota > 250 || contractWorkQuota > 250)) {
      throw new Error("Les quotités exprimées en heures doivent être inférieures ou égales à 250,00 pour la période.");
    }
    const workModalityCode = exactCode(formData, "workModalityCode", "La modalité d'exercice du temps de travail", 2);
    const baseSchemeSupplementCode = listedCode(formData, "baseSchemeSupplementCode", "Le complément de base au régime obligatoire", BASE_SCHEME_SUPPLEMENTS);
    const sicknessRegimeCode = exactCode(formData, "sicknessRegimeCode", "Le régime maladie", 3);
    const workLocationId = code(formData, "workLocationId", "L'identifiant du lieu de travail", 14);
    if (workLocationId.length < 2) throw new Error("L'identifiant du lieu de travail doit comporter entre 2 et 14 caractères.");
    const oldAgeRegimeCode = exactCode(formData, "oldAgeRegimeCode", "Le régime vieillesse", 3);
    const foreignWorkerCode = listedCode(formData, "foreignWorkerCode", "Le statut de travailleur à l'étranger", FOREIGN_WORKER_CODES);
    const employmentStatusCode = listedCode(formData, "employmentStatusCode", "Le statut d'emploi", EMPLOYMENT_STATUS_CODES);
    const multipleJobsCode = listedCode(formData, "multipleJobsCode", "Le code emplois multiples", MULTIPLICITY_CODES);
    const multipleEmployersCode = listedCode(formData, "multipleEmployersCode", "Le code employeurs multiples", MULTIPLICITY_CODES);
    const workAccidentRegimeCode = exactCode(formData, "workAccidentRegimeCode", "Le régime AT/MP", 3);
    const workAccidentRiskCode = code(formData, "workAccidentRiskCode", "Le code risque AT/MP", 6);
    if (workAccidentRiskCode.length < 5) throw new Error("Le code risque AT/MP doit comporter 5 ou 6 caractères et provenir de la notification CARSAT/MSA.");
    assertDsnWorkAccidentRiskCode(workAccidentRiskCode);
    const id = existing[0]?.id ?? randomUUID();

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO "dsn_employee_profiles"
          ("id", "organizationId", "employeeId", "nirCiphertext", "birthDate", "birthPlace",
           "birthDepartment", "birthCountryCode", "euClassificationCode", "addressLine", "postalCode", "city", "countryCode", "contractNumber",
           "contractNatureCode", "fixedTermReasonCode", "publicPolicyCode", "pcsEsecCode", "conventionalStatusCode",
           "retirementStatusCode", "workUnitCode", "referenceWorkQuota", "contractWorkQuota",
           "workModalityCode", "baseSchemeSupplementCode", "sicknessRegimeCode", "workLocationId", "oldAgeRegimeCode",
           "foreignWorkerCode", "employmentStatusCode", "multipleJobsCode", "multipleEmployersCode",
           "workAccidentRegimeCode", "workAccidentRiskCode", "preparedDiplomaLevel", "updatedAt")
        VALUES
          (${id}, ${membership.organizationId}, ${employee.id}, ${nirCiphertext}, ${birthDate}::date, ${birthPlace},
           ${birthDepartment}, ${birthCountryCode}, ${euClassificationCode}, ${addressLine}, ${postalCode}, ${city}, ${countryCode}, ${contractNumber},
           ${contractNatureCode}, ${fixedTermReasonCode}, ${publicPolicyCode}, ${pcsEsecCode}, ${conventionalStatusCode},
           ${retirementStatusCode}, ${workUnitCode}, ${referenceWorkQuota}, ${contractWorkQuota},
           ${workModalityCode}, ${baseSchemeSupplementCode}, ${sicknessRegimeCode}, ${workLocationId}, ${oldAgeRegimeCode},
           ${foreignWorkerCode}, ${employmentStatusCode}, ${multipleJobsCode}, ${multipleEmployersCode},
           ${workAccidentRegimeCode}, ${workAccidentRiskCode}, ${preparedDiplomaLevel || null}, CURRENT_TIMESTAMP)
        ON CONFLICT ("organizationId", "employeeId") DO UPDATE SET
          "nirCiphertext" = EXCLUDED."nirCiphertext",
          "birthDate" = EXCLUDED."birthDate",
          "birthPlace" = EXCLUDED."birthPlace",
          "birthDepartment" = EXCLUDED."birthDepartment",
          "birthCountryCode" = EXCLUDED."birthCountryCode",
          "euClassificationCode" = EXCLUDED."euClassificationCode",
          "addressLine" = EXCLUDED."addressLine",
          "postalCode" = EXCLUDED."postalCode",
          "city" = EXCLUDED."city",
          "countryCode" = EXCLUDED."countryCode",
          "contractNumber" = EXCLUDED."contractNumber",
          "contractNatureCode" = EXCLUDED."contractNatureCode",
          "fixedTermReasonCode" = EXCLUDED."fixedTermReasonCode",
          "publicPolicyCode" = EXCLUDED."publicPolicyCode",
          "pcsEsecCode" = EXCLUDED."pcsEsecCode",
          "conventionalStatusCode" = EXCLUDED."conventionalStatusCode",
          "retirementStatusCode" = EXCLUDED."retirementStatusCode",
          "workUnitCode" = EXCLUDED."workUnitCode",
          "referenceWorkQuota" = EXCLUDED."referenceWorkQuota",
          "contractWorkQuota" = EXCLUDED."contractWorkQuota",
          "workModalityCode" = EXCLUDED."workModalityCode",
          "baseSchemeSupplementCode" = EXCLUDED."baseSchemeSupplementCode",
          "sicknessRegimeCode" = EXCLUDED."sicknessRegimeCode",
          "workLocationId" = EXCLUDED."workLocationId",
          "oldAgeRegimeCode" = EXCLUDED."oldAgeRegimeCode",
          "foreignWorkerCode" = EXCLUDED."foreignWorkerCode",
          "employmentStatusCode" = EXCLUDED."employmentStatusCode",
          "multipleJobsCode" = EXCLUDED."multipleJobsCode",
          "multipleEmployersCode" = EXCLUDED."multipleEmployersCode",
          "workAccidentRegimeCode" = EXCLUDED."workAccidentRegimeCode",
          "workAccidentRiskCode" = EXCLUDED."workAccidentRiskCode",
          "preparedDiplomaLevel" = EXCLUDED."preparedDiplomaLevel",
          "updatedAt" = CURRENT_TIMESTAMP
      `;
      await tx.auditLog.create({
        data: {
          id: randomUUID(),
          organizationId: membership.organizationId,
          actorUserId: user.id,
          action: "dsn.employee.profile.updated",
          entityType: "Employee",
          entityId: employee.id,
          metadata: { nirStoredEncrypted: true },
        },
      });
    });

    revalidatePath("/dashboard/payroll/dsn");
    revalidatePath(`/dashboard/payroll/dsn/employees/${employee.id}`);
    return { success: `Profil DSN de ${employee.firstName} ${employee.lastName} enregistré.` };
  } catch (error) {
    return { error: userFacingError(error, "Impossible d'enregistrer le profil DSN.") };
  }
}

export async function saveDsnComplementaryAffiliations(employeeId: string, _previousState: DsnFormState, formData: FormData): Promise<DsnFormState> {
  try {
    const { membership, user } = await adminContext();
    const configurations = ["SANTE", "PREVOYANCE"].filter((coverage) => value(formData, coverage + ".enabled") === "1").map((coverage) => {
      if (value(formData, coverage + ".confirmed") !== "1") throw new Error("Confirmez les composants et la périodicité figurant dans votre fiche de paramétrage.");
      return {
        coverage, organismCode: value(formData, coverage + ".organismCode"), contractReference: value(formData, coverage + ".contractReference"),
        delegateCode: value(formData, coverage + ".delegateCode"), populationCode: value(formData, coverage + ".populationCode"),
        optionCode: value(formData, coverage + ".optionCode"), validFrom: value(formData, coverage + ".validFrom"),
        validUntil: value(formData, coverage + ".validUntil"), paymentFrequency: "MONTHLY",
        componentCodes: coverage === "SANTE" ? ["20"] : ["11", "24"], sourceReference: value(formData, coverage + ".sourceReference"),
      };
    });
    const affiliations = normalizeDsnComplementaryAffiliations(configurations);
    await prisma.$transaction(async (tx) => {
      const changed = await tx.$executeRaw`
        UPDATE "dsn_employee_profiles" SET "complementaryAffiliations" = ${JSON.stringify(affiliations)}::jsonb, "updatedAt" = CURRENT_TIMESTAMP
        WHERE "organizationId" = ${membership.organizationId} AND "employeeId" = ${employeeId}
      `;
      if (changed !== 1) throw new Error("Enregistrez d'abord le profil DSN du salarié dans cette organisation.");
      await tx.auditLog.create({ data: { id: randomUUID(), organizationId: membership.organizationId, actorUserId: user.id,
        action: "dsn.employee.affiliations.updated", entityType: "Employee", entityId: employeeId,
        metadata: { coverages: affiliations.map((item) => item.coverage) } } });
    });
    revalidatePath("/dashboard/payroll/dsn");
    revalidatePath(`/dashboard/payroll/dsn/employees/${employeeId}`);
    return { success: "Affiliations complémentaires enregistrées pour le pré-contrôle DSN." };
  } catch (error) {
    return { error: userFacingError(error, "Impossible d'enregistrer les affiliations complémentaires.") };
  }
}
