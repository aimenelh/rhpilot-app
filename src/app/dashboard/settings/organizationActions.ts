"use server";

import { Prisma } from "@prisma/client";
import { AUTH_CONTEXT_COOKIE } from "@/lib/authContext";
import { userFacingError } from "@/lib/userFacingError";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentMembership } from "@/lib/auth";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { isParisDayAfter } from "@/lib/parisDate";
import { parsePayrollSettingsForm } from "@/lib/payroll/bulletin/settings-form";
import { COLLECTIVE_AGREEMENT_SOURCE, KNOWN_CONVENTIONS } from "@/lib/collective-agreement-referential";
import { lookupCommuneCode, normalizeNafCode } from "@/lib/company-registry";
import { refreshMobilityRateFromUrssaf, syncOrganizationFromRegistry } from "@/lib/organization-registry-sync";

const LEGAL_CATEGORIES = ["EI", "SARL", "SAS", "SELARL", "SELAS", "association", "autre"] as const;

function setOrganizationSavedCookie() {
  cookies().set("rhpilot-organization-saved", "1", {
    path: "/dashboard/configuration/organisation",
    maxAge: 10,
    httpOnly: true,
    sameSite: "lax",
  });
}

function normalizeConventionName(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function resolveCollectiveAgreement(formData: FormData) {
  const idccRaw = String(formData.get("collectiveAgreementIdcc") ?? "").trim();
  const nameRaw = String(formData.get("collectiveAgreementName") ?? "").trim();
  if (!idccRaw && !nameRaw) return null;
  if (nameRaw.length > 200) throw new Error("Le nom de la convention collective est trop long.");
  if (idccRaw && !/^\d{4}$/.test(idccRaw)) throw new Error("L'IDCC doit comporter exactement 4 chiffres.");

  const normalizedName = normalizeConventionName(nameRaw);
  const aliasIdcc = normalizedName === "syntec" ? "1486" : null;
  const requestedIdcc = idccRaw || aliasIdcc;

  if (requestedIdcc) {
    const existing = await prisma.collectiveAgreement.findUnique({ where: { idcc: requestedIdcc } });
    if (existing) return { id: existing.id, name: existing.name };
    const known = KNOWN_CONVENTIONS.find((agreement) => agreement.idcc === requestedIdcc);
    if (known) {
      const created = await prisma.collectiveAgreement.create({
        data: {
          id: `ccn-${known.idcc}`,
          idcc: known.idcc,
          name: known.name,
          sourceName: COLLECTIVE_AGREEMENT_SOURCE.name,
          sourceUrl: COLLECTIVE_AGREEMENT_SOURCE.url,
          status: "ACTIVE",
        },
      });
      return { id: created.id, name: created.name };
    }
    if (!nameRaw)
      throw new Error(
        "Cette convention n'est pas encore référencée dans RH Pilot. Renseignez son nom pour l'ajouter au référentiel.",
      );
    const id = `ccn-${requestedIdcc}`;
    const created = await prisma.collectiveAgreement.create({
      data: {
        id,
        idcc: requestedIdcc,
        name: nameRaw,
        sourceName: COLLECTIVE_AGREEMENT_SOURCE.name,
        sourceUrl: COLLECTIVE_AGREEMENT_SOURCE.url,
        status: "ACTIVE",
      },
    });
    return { id: created.id, name: created.name };
  }

  const existingByName = await prisma.collectiveAgreement.findFirst({
    where: { name: { equals: nameRaw, mode: "insensitive" } },
  });
  if (existingByName) return { id: existingByName.id, name: existingByName.name };
  const known = KNOWN_CONVENTIONS.find((agreement) => normalizeConventionName(agreement.name) === normalizedName);
  if (known) {
    const existingKnown = await prisma.collectiveAgreement.findUnique({ where: { idcc: known.idcc } });
    if (existingKnown) return { id: existingKnown.id, name: existingKnown.name };
    const created = await prisma.collectiveAgreement.create({
      data: {
        id: `ccn-${known.idcc}`,
        idcc: known.idcc,
        name: known.name,
        sourceName: COLLECTIVE_AGREEMENT_SOURCE.name,
        sourceUrl: COLLECTIVE_AGREEMENT_SOURCE.url,
        status: "ACTIVE",
      },
    });
    return { id: created.id, name: created.name };
  }
  throw new Error(
    "Convention collective introuvable. Sélectionnez une convention dans la liste ou renseignez son IDCC.",
  );
}

/** Chaque écran n'écrit que ses propres champs. Une valeur omise n'efface jamais un autre réglage. */
export async function saveCompanySection(
  section: string,
  version: string,
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const membership = await getCurrentMembership();
  if (!membership || membership.organization.deletedAt || cookies().get(AUTH_CONTEXT_COOKIE)?.value === "employee")
    return { error: "Reconnectez-vous à l’espace RH." };
  const { organizationId, organization: org } = membership;
  const text = (key: string) => String(formData.get(key) ?? "").trim();
  const rate = (key: string, min: number, max: number, label: string) => {
    const raw = text(key).replace(",", ".");
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max)
      throw new Error(label + " doit être compris entre " + min + " et " + max + ".");
    return n;
  };
  const json = (data: unknown) => (data == null ? Prisma.DbNull : (data as Prisma.InputJsonValue));
  const refresh = {
    mobilityRate: null,
    mobilityRateSource: null,
    mobilityRateDetail: null,
    mobilityRateCheckedAt: null,
  };
  const fields: Record<string, string[]> = {
    role: ["functionalRole"],
    identite: [
      "legalCategory",
      "companyCreationDate",
      "payrollPostalCode",
      "payrollCity",
      "payrollDepartment",
      "payrollAddress",
      "payrollNafCode",
    ],
    convention: ["collectiveAgreementIdcc", "collectiveAgreementName"],
    conges: ["paidLeaveMethod", "workedSolidarityDay"],
    avantages: ["mealVoucherFaceValue", "mealVoucherEmployerShare", "transportEmployerShare"],
    mutuelle: ["healthPlanMonthlyAmount", "healthPlanEmployerRate"],
    cotisations: ["payrollHeadcount", "mobilityRate", "atmpRate"],
    arrets: ["ijssSubrogation", "sickPayRule.enabled", "workAccidentPayRule.enabled"],
    prevoyance: ["cadre", "nonCadre"].flatMap((k) =>
      ["employeeT1", "employeeT2", "employerT1", "employerT2"].map((n) => "prevoyance." + k + "." + n),
    ),
  };
  if (!Object.prototype.hasOwnProperty.call(fields, section) || !fields[section].every((k) => formData.has(k)))
    return { error: "Le formulaire est incomplet. Actualisez la page." };
  try {
    if (section === "role") {
      if (version !== membership.updatedAt.toISOString())
        return { error: "Votre fonction a changé. Actualisez la page." };
      const role = text("functionalRole");
      if (role !== "" && role !== "RH" && role !== "DIRIGEANT") return { error: "Choisissez votre fonction." };
      const updated = await prisma.membership.updateMany({
        where: {
          id: membership.id,
          userId: membership.userId,
          organizationId,
          deletedAt: null,
          updatedAt: membership.updatedAt,
        },
        data: { functionalRole: role || null },
      });
      if (!updated.count) throw new Error("Votre accès a changé. Actualisez la page.");
    } else {
      if (!isOrganizationAdmin(membership))
        return { error: "Seuls les administrateurs peuvent modifier ces informations." };
      const stale =
        "Les informations ont changé entre-temps. Actualisez la page et vérifiez les nouvelles valeurs.";
      if (version !== org.updatedAt.toISOString()) return { error: stale };
      let data: Prisma.OrganizationUncheckedUpdateInput = {};
      if (section === "identite") {
        const legalCategory = text("legalCategory") || null;
        if (legalCategory && !LEGAL_CATEGORIES.some((v) => v === legalCategory))
          throw new Error("Choisissez une forme juridique.");
        const raw = text("companyCreationDate"),
          companyCreationDate = raw ? parseIsoDateOnly(raw) : null;
        if (raw && (!companyCreationDate || isParisDayAfter(companyCreationDate)))
          throw new Error("Vérifiez la date de création. Elle ne peut pas être future.");
        const payrollPostalCode = text("payrollPostalCode") || null,
          payrollCity = text("payrollCity") || null;
        if (payrollPostalCode && !/^\d{5}$/.test(payrollPostalCode))
          throw new Error("Le code postal doit contenir 5 chiffres.");
        const naf = text("payrollNafCode"),
          payrollNafCode = naf ? normalizeNafCode(naf) : null;
        if (naf && !payrollNafCode) throw new Error("Vérifiez le code APE. Exemple de format accepté, 6202A.");
        data = {
          legalCategory,
          companyCreationDate,
          payrollAddress: text("payrollAddress") || null,
          payrollPostalCode,
          payrollCity,
          payrollDepartment: text("payrollDepartment") || null,
          payrollNafCode,
        };
        if (payrollCity !== org.payrollCity || payrollPostalCode !== org.payrollPostalCode) {
          data.payrollCommuneCode = payrollCity ? await lookupCommuneCode(payrollPostalCode, payrollCity) : null;
          if (org.mobilityRateSource !== "MANUEL") Object.assign(data, refresh);
        }
      } else if (section === "convention") {
        // Les dossiers historiques peuvent ne contenir qu’un libellé libre.
        if (
          !org.collectiveAgreementId &&
          !text("collectiveAgreementIdcc") &&
          org.conventionCollective?.trim() &&
          text("collectiveAgreementName") === org.conventionCollective.trim()
        )
          return { ok: true };
        const cc = await resolveCollectiveAgreement(formData);
        data = { collectiveAgreementId: cc?.id ?? null, conventionCollective: cc?.name ?? null };
      } else if (section === "mutuelle") {
        data = {
          healthPlanMonthlyAmount: rate("healthPlanMonthlyAmount", 0.01, 10000, "Le montant"),
          healthPlanEmployerRate: rate("healthPlanEmployerRate", 50, 100, "Le pourcentage employeur"),
        };
      } else {
        const p = parsePayrollSettingsForm((k) =>
          fields[section].includes(k) ||
          (section === "conges" && k.startsWith("paidLeaveWorkingDays.")) ||
          (section === "arrets" && /^(sickPayRule|workAccidentPayRule)\./.test(k))
            ? formData.get(k)
            : null,
        );
        if (section === "conges") {
          if (!["OUVRES", "OUVRABLES"].includes(text("paidLeaveMethod")))
            throw new Error("Choisissez le mode de décompte.");
          data = {
            paidLeaveMethod: p.paidLeaveMethod,
            paidLeaveWorkingDays: json(p.paidLeaveWorkingDays),
            workedSolidarityDay: p.workedSolidarityDay,
          };
        } else if (section === "avantages") {
          data = {
            transportEmployerShare: p.transportEmployerShare,
            mealVoucherFaceValue: p.mealVoucherFaceValue,
            mealVoucherEmployerShare: p.mealVoucherEmployerShare,
          };
        } else if (section === "prevoyance") {
          data = { prevoyanceRates: json(p.prevoyanceRates) };
        } else if (section === "arrets") {
          data = {
            ijssSubrogation: p.ijssSubrogation,
            sickPayRule: json(p.sickPayRule),
            workAccidentPayRule: json(p.workAccidentPayRule),
          };
        } else if (section === "cotisations") {
          data = { atmpRate: rate("atmpRate", 0, 100, "Le taux AT/MP"), payrollHeadcount: p.payrollHeadcount };
          if (p.mobilityRate !== null)
            Object.assign(data, refresh, { mobilityRate: p.mobilityRate, mobilityRateSource: "MANUEL" });
          else if (org.mobilityRateSource === "MANUEL") Object.assign(data, refresh);
        }
      }
      const updated = await prisma.organization.updateMany({
        where: {
          id: organizationId,
          deletedAt: null,
          updatedAt: org.updatedAt,
          memberships: {
            some: {
              id: membership.id,
              userId: membership.userId,
              deletedAt: null,
              accessRole: { in: ["OWNER", "ADMIN"] },
            },
          },
        },
        data,
      });
      if (!updated.count) throw new Error(stale);
      if (section === "cotisations" || section === "identite") {
        const row = await prisma.organization.findUnique({
          where: { id: organizationId },
          select: { mobilityRateSource: true, payrollCommuneCode: true },
        });
        if (row?.payrollCommuneCode && !row.mobilityRateSource)
          await refreshMobilityRateFromUrssaf(
            organizationId,
            row.payrollCommuneCode,
            new Date().toISOString().slice(0, 10),
          ).catch(() => null);
      }
    }
  } catch (error) {
    return {
      error: userFacingError(error, "Les modifications n’ont pas pu être enregistrées. Vérifiez les champs."),
    };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function refreshOrganizationFromRegistry() {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const outcome = await syncOrganizationFromRegistry(membership.organizationId, "OVERWRITE");
  const message =
    outcome.status === "SYNCED"
      ? [
          outcome.updatedFields.length > 0
            ? "Informations mises à jour depuis le répertoire Sirene."
            : "Tout était déjà à jour avec le répertoire Sirene.",
          ...outcome.notes,
        ].join(" ")
      : outcome.message;
  cookies().set(
    "rhpilot-registry-sync",
    encodeURIComponent(JSON.stringify({ ok: outcome.status === "SYNCED", message })),
    { path: "/dashboard/configuration/organisation", maxAge: 15, httpOnly: true, sameSite: "lax" },
  );
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  revalidatePath("/dashboard/payroll");
  redirect("/dashboard/configuration/organisation");
}

export async function updateConventionCollective(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const raw = String(formData.get("conventionCollective") ?? "").trim();
  await prisma.organization.update({
    where: { id: membership.organizationId },
    data: { conventionCollective: raw || null },
  });
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  revalidatePath("/dashboard/employees");
  revalidatePath("/dashboard/events");
  setOrganizationSavedCookie();
  redirect("/dashboard/configuration/organisation");
}

export async function updateFunctionalRole(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  const raw = String(formData.get("functionalRole") ?? "");
  const value = raw === "RH" || raw === "DIRIGEANT" ? raw : null;
  await prisma.membership.update({ where: { id: membership.id }, data: { functionalRole: value } });
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  setOrganizationSavedCookie();
  redirect("/dashboard/configuration/organisation");
}

export async function updateLegalCategory(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const raw = String(formData.get("legalCategory") ?? "").trim();
  const value = raw === "" ? null : raw;
  if (value !== null && !LEGAL_CATEGORIES.includes(value as (typeof LEGAL_CATEGORIES)[number]))
    throw new Error("Forme juridique invalide.");
  await prisma.$executeRaw`UPDATE "organizations" SET "legalCategory" = ${value} WHERE "id" = ${membership.organizationId}`;
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  revalidatePath("/dashboard/payroll");
  setOrganizationSavedCookie();
  redirect("/dashboard/configuration/organisation");
}

export async function updateAtmpRate(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const raw = String(formData.get("atmpRate") ?? "")
    .trim()
    .replace(",", ".");
  const value = raw === "" ? null : Number(raw);
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100))
    throw new Error("Le taux AT/MP doit être compris entre 0 et 100 %.");
  await prisma.$executeRaw`UPDATE "organizations" SET "atmpRate" = ${value} WHERE "id" = ${membership.organizationId}`;
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  revalidatePath("/dashboard/payroll");
  setOrganizationSavedCookie();
  redirect("/dashboard/configuration/organisation");
}

export async function updateHealthPlan(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const monthlyAmountRaw = String(formData.get("healthPlanMonthlyAmount") ?? "")
    .trim()
    .replace(",", ".");
  const employerRateRaw = String(formData.get("healthPlanEmployerRate") ?? "")
    .trim()
    .replace(",", ".");
  const monthlyAmount = monthlyAmountRaw === "" ? null : Number(monthlyAmountRaw);
  const employerRate = employerRateRaw === "" ? null : Number(employerRateRaw);
  if (monthlyAmount !== null && (!Number.isFinite(monthlyAmount) || monthlyAmount <= 0 || monthlyAmount > 10000))
    throw new Error("Le montant mensuel de la complémentaire santé doit être supérieur à 0 €.");
  if (employerRate !== null && (!Number.isFinite(employerRate) || employerRate < 50 || employerRate > 100))
    throw new Error("La part employeur de la complémentaire santé doit être comprise entre 50 % et 100 %.");
  await prisma.$executeRaw`UPDATE "organizations" SET "healthPlanMonthlyAmount" = ${monthlyAmount}, "healthPlanEmployerRate" = ${employerRate} WHERE "id" = ${membership.organizationId}`;
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/organisation");
  revalidatePath("/dashboard/payroll");
  setOrganizationSavedCookie();
  redirect("/dashboard/configuration/organisation");
}

export async function revertTaskTemplateOverride(overrideId: string) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN") {
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier les parcours.");
  }
  await prisma.taskTemplateOverride.deleteMany({
    where: { id: overrideId, organizationId: membership.organizationId },
  });
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/parcours");
}

export async function createReminderRule(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  const rawDays = String(formData.get("daysBeforeDue") ?? "").trim();
  const daysBeforeDue = rawDays ? Number(rawDays) : NaN;
  const notifyAssignee = formData.get("notifyAssignee") === "on";
  const notifyManager = formData.get("notifyManager") === "on";
  if (!Number.isInteger(daysBeforeDue) || daysBeforeDue < 0 || daysBeforeDue > 90)
    throw new Error("Le délai doit être un nombre de jours entre 0 et 90.");
  if (!notifyAssignee && !notifyManager) throw new Error("Choisissez au moins un destinataire.");
  const existing = await prisma.reminderRule.findFirst({
    where: { organizationId: membership.organizationId, daysBeforeDue },
  });
  if (existing) throw new Error(`Une règle existe déjà pour ${daysBeforeDue} jour(s) avant l'échéance.`);
  await prisma.reminderRule.create({
    data: { organizationId: membership.organizationId, daysBeforeDue, notifyAssignee, notifyManager },
  });
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/notifications");
}

export async function deleteReminderRule(ruleId: string) {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Non authentifié ou aucune organisation active");
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN")
    throw new Error("Seuls les propriétaires et administrateurs peuvent modifier ce réglage.");
  await prisma.reminderRule.deleteMany({ where: { id: ruleId, organizationId: membership.organizationId } });
  revalidatePath("/dashboard/configuration");
  revalidatePath("/dashboard/configuration/notifications");
}
