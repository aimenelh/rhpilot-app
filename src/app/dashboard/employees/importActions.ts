"use server";

import { randomUUID } from "node:crypto";
import { billableEmployeeWhere } from "@/lib/billingEmployeeScope";
import { FREE_TIER_LIMIT, hasProAccess } from "@/lib/billingPolicy";
import { digest } from "@/lib/cabinet/register";
import { cabinetAvailable } from "@/lib/cabinet/availability";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentMembership, getCurrentUser } from "@/lib/auth";
import { parseEmployeeCsv } from "@/lib/employeeCsv";
import { employeeIdentityKey } from "@/lib/employeeIdentity";
import { checkFreeTierLimit } from "./actions";
import { saveEmployeeWorkProfile } from "@/lib/employeeWorkProfile";

export type ImportState =
  | {
      error?: string;
      success?: string;
      preview?: {
        revision: string;
        names: { line: number; name: string; hire: string; reference: string }[];
        issues: { line: number; message: string }[];
        rejected: number[];
        columns: string[];
        ignored: string[];
      };
    }
  | undefined;

export async function importEmployeesCsv(_prevState: ImportState, formData: FormData): Promise<ImportState> {
  const membership = await getCurrentMembership();
  const user = await getCurrentUser();
  if (!membership || !user) {
    return { error: "Session expirée, veuillez recharger la page." };
  }
  if (membership.accessRole !== "OWNER" && membership.accessRole !== "ADMIN") {
    return { error: "Seuls les propriétaires et administrateurs peuvent importer des salariés." };
  }

  const csvText = String(formData.get("csvText") ?? "");
  if (!csvText.trim()) {
    return { error: "Collez le contenu du fichier CSV avant d'importer." };
  }

  const { rows, errors, columns = [], ignored = [] } = parseEmployeeCsv(csvText);
  const { organizationId } = membership;
  const references = rows.map((r) => r.reference).filter(Boolean);
  if (references.length && !(await cabinetAvailable()))
    return { error: "Les matricules du cabinet ne sont pas encore activés sur cette base." };
  const [existing, profiles] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId },
      select: { firstName: true, lastName: true, hireDate: true },
    }),
    references.length
      ? prisma.cabinetProfile.findMany({
          where: { organizationId, reference: { in: references } },
          select: { reference: true },
        })
      : [],
  ]);
  const keys = new Set(existing.map(employeeIdentityKey)),
    codes = new Set(profiles.map((p) => p.reference));
  const collisions = [];
  for (const row of rows) {
    const key = employeeIdentityKey(row);
    if (keys.has(key))
      collisions.push({
        line: row.line,
        message:
          "Nom, prénom et date d’embauche déjà présents dans le fichier ou l’équipe. Vérifiez aussi les archives.",
      });
    if (row.reference && codes.has(row.reference))
      collisions.push({ line: row.line, message: "Matricule déjà utilisé dans le fichier ou l’équipe." });
    keys.add(key);
    if (row.reference) codes.add(row.reference);
  }
  const limits = rows.length ? await checkFreeTierLimit(organizationId, rows.length) : null;
  const error = !rows.length
    ? (errors[0]?.message ?? "Aucune ligne valide.")
    : collisions.length
      ? "Doublon détecté. Corrigez le fichier avant de poursuivre."
      : (limits ?? undefined);
  const issues = [...errors, ...collisions];
  const accepted = new Set(rows.map((r) => r.line));
  const revision = digest([organizationId, csvText]);
  if (error || formData.get("revision") !== revision) {
    return {
      error,
      preview: {
        revision,
        columns,
        ignored,
        issues,
        rejected: errors.map((e) => e.line).filter((i) => i > 1 && !accepted.has(i)),
        names: rows.map((r) => ({
          line: r.line,
          name: r.firstName + " " + r.lastName,
          hire: r.hireDate.toISOString().slice(0, 10),
          reference: r.reference,
        })),
      },
    };
  }

  // Import atomique : soit toutes les lignes validées sont créées avec
  // leur trace d'audit, soit aucune ne l'est. Une panne au milieu d'un
  // fichier ne doit jamais laisser une demi-importation silencieuse.
  try {
    await prisma.$transaction(
      async (tx) => {
        // Vérifier à nouveau sous transaction si une deuxième fenêtre a importé les mêmes salariés.
        const org = await tx.organization.findUniqueOrThrow({
          where: { id: organizationId },
          select: { subscriptionStatus: true },
        });
        if (!hasProAccess(org.subscriptionStatus)) {
          const active = await tx.employee.count({ where: billableEmployeeWhere(organizationId) });
          if (active + rows.length > FREE_TIER_LIMIT) throw new Error("Limite atteinte");
        }
        const now = await tx.employee.findMany({
          where: { organizationId },
          select: { firstName: true, lastName: true, hireDate: true },
        });
        const saved = new Set(now.map(employeeIdentityKey));
        if (rows.some((r) => saved.has(employeeIdentityKey(r)))) throw new Error("Conflit de fiches");
        for (const row of rows) {
          const created = await tx.employee.create({
            data: {
              organizationId: membership.organizationId,
              firstName: row.firstName,
              lastName: row.lastName,
              civility: row.civility,
              professionalCategory: row.professionalCategory,
              position: row.position,
              hireDate: row.hireDate,
              contractType: row.contractType,
              contractEndDate: row.contractEndDate,
              probationDuration: row.probationDuration,
              probationDurationUnit: row.probationDurationUnit,
              nextMedicalVisitDate: row.nextMedicalVisitDate,
            },
            select: { id: true },
          });
          if (row.reference)
            await tx.cabinetProfile.create({
              data: { organizationId, employeeId: created.id, reference: row.reference },
            });
          if (row.weeklyHours !== null) {
            await saveEmployeeWorkProfile(tx, {
              organizationId: membership.organizationId,
              employeeId: created.id,
              effectiveFrom: row.hireDate,
              weeklyHours: row.weeklyHours,
              weeklySchedule: row.weeklySchedule,
              baseSalaryCents: row.baseSalaryCents,
            });
          }
        }

        await tx.auditLog.create({
          data: {
            id: randomUUID(),
            organizationId: membership.organizationId,
            actorUserId: user.id,
            action: "employees.imported",
            entityType: "Organization",
            entityId: membership.organizationId,
            metadata: { count: rows.length, errorCount: errors.length },
          },
        });
      },
      { isolationLevel: "Serializable", timeout: 25000 },
    );
  } catch {
    return {
      error: "Import interrompu. Aucune fiche ajoutée. Actualisez le dossier puis vérifiez les lignes.",
    };
  }

  const missingWorkTime = rows.filter((row) => row.weeklyHours === null).length;
  const parts = [`${rows.length} salarié${rows.length > 1 ? "s" : ""} importé${rows.length > 1 ? "s" : ""}`];
  if (missingWorkTime > 0) {
    parts.push(`${missingWorkTime} temps de travail à compléter`);
  }
  if (errors.length) parts.push("vérifiez les lignes signalées dans l’aperçu");

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/employees");
  revalidatePath("/dashboard/cabinet");
  return { success: parts.join(", ") };
}
