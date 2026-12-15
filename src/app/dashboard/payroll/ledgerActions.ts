"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getPayrollMembership } from "@/lib/payrollAccess";
import { csvForLedger, monthlyLedger, LEDGER_CHECK, type PeriodRef } from "@/lib/payroll/monthly-ledger";
import { entryTabOf, parseCellInput } from "@/lib/payroll/entry-grid";
import { getBulletinVariable } from "@/lib/payroll/bulletin/variables";
export type Command =
  | { kind: "check"; version: string; checked: boolean }
  | { kind: "all"; checked: boolean }
  | { kind: "export" }
  | { kind: "save"; employeeId: string; code: string; raw: string; existing?: string };
type Result = { error: string } | { success: true; csv?: string; revision?: string; versions?: string[] };
const conflict = { error: "Ce mois a changé. Actualisez la page avant de continuer." };
export async function ledgerAction(periodId: string, revision: string, command: Command): Promise<Result> {
  const m = await getPayrollMembership();
  if (!m || !["OWNER", "ADMIN"].includes(m.accessRole)) return { error: "Accès à la paie indisponible." };
  const { organizationId, userId } = m;
  try {
    const result = await prisma.$transaction(
      async (tx): Promise<Result> => {
        const [period] = await tx.$queryRaw<
          PeriodRef[]
        >`SELECT "id","year","month","status" FROM "payroll_periods" WHERE "organizationId"=${organizationId} AND "id"=${periodId} FOR UPDATE`;
        if (!period) return { error: "Mois introuvable." };
        const ledger = await monthlyLedger(tx, organizationId, period);
        if (ledger.revision !== revision) return conflict;
        const event = {
          id: randomUUID(),
          organizationId,
          actorUserId: userId,
          entityType: "PayrollPeriod",
          entityId: period.id,
          createdAt: new Date(),
        };
        if (command.kind === "export") {
          const csv = csvForLedger(ledger);
          if (!csv) return { error: "Vérifiez les lignes du mois avant l’export." };
          await tx.auditLog.create({
            data: { ...event, action: "payroll.variables.export", metadata: { count: ledger.rows.length } },
          });
          return { success: true, csv };
        }
        if (period.status !== "DRAFT") return { error: "La saisie de ce mois est fermée." };
        if (command.kind === "save") {
          const { employeeId, code, raw, existing } = command;
          const person = ledger.people.find((p) => p.id === employeeId);
          const def = getBulletinVariable(code);
          if (!def || !entryTabOf(code) || !person || typeof raw !== "string")
            return { error: "Salarié ou variable hors périmètre." };
          if (
            (code.startsWith("OVERTIME_") && person.partTime === true) ||
            (code.startsWith("COMPLEMENTARY_") && person.partTime === false)
          )
            return { error: "Choisissez des heures compatibles avec le temps de travail du salarié." };
          const value = parseCellInput(raw, def.unit);
          if ("error" in value) return value;
          if (!value.value) return { error: "Indiquez une valeur supérieure à zéro." };
          const matches = ledger.rows.filter((r) => !r.absenceId && r.employeeId === employeeId && r.code === code);
          if (existing) {
            const row = matches.find((r) => r.id === existing && r.editable);
            if (!row) return conflict;
            const update = await tx.payrollVariable.updateMany({
              where: {
                id: existing,
                organizationId,
                payrollPeriodId: period.id,
                employeeId,
                code,
                reference: null,
                source: "MANUAL",
              },
              data: { amount: value.value },
            });
            if (!update.count) throw Error("stale");
          } else {
            if (matches.length)
              return { error: "Cette variable existe déjà. Ouvrez sa ligne pour modifier la valeur." };
            await tx.payrollVariable.create({
              data: {
                id: randomUUID(),
                employeeId,
                organizationId,
                payrollPeriodId: period.id,
                code,
                label: def.label,
                amount: value.value,
                unit: def.unit,
                source: "MANUAL",
              },
            });
          }
          await tx.$executeRaw`DELETE FROM "payroll_entry_reviews" WHERE "organizationId"=${organizationId} AND "payrollPeriodId"=${period.id} AND "employeeId"=${employeeId}`;
          await tx.auditLog.create({ data: { ...event, action: "payroll.entry.saved", metadata: { cells: 1 } } });
          return { success: true };
        }
        if (!["check", "all"].includes(command.kind) || typeof command.checked !== "boolean") return conflict;
        if (command.kind === "check" && !ledger.rows.some((r) => r.version === command.version)) return conflict;
        const versions = ledger.rows
          .filter((row) => (command.kind === "all" || row.version === command.version ? command.checked : row.checked))
          .map((r) => r.version);
        await tx.auditLog.create({ data: { ...event, action: LEDGER_CHECK, metadata: { versions } } });
        return { success: true, versions };
      },
      { isolationLevel: "Serializable", timeout: 12000 },
    );
    if ("success" in result && command.kind !== "export") {
      revalidatePath("/dashboard/payroll");
      if (command.kind === "save") revalidatePath("/dashboard/payroll/" + periodId);
    }
    return result;
  } catch {
    return { error: "Opération non confirmée. Actualisez le mois pour vérifier son état." };
  }
}
