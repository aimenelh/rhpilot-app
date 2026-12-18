"use server";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { getPayrollMembership } from "@/lib/payrollAccess";
import { prisma } from "@/lib/prisma";
import { entryTabOf, parseCellInput } from "@/lib/payroll/entry-grid";
import { getBulletinVariable } from "@/lib/payroll/bulletin/variables";
import { lockPayrollAbsenceChanges } from "@/lib/payroll/period-absence-safety";
import { cabinetAvailable } from "@/lib/cabinet/availability";
import { sheet } from "@/lib/cabinet/worksheet";
import {
  CabinetError,
  conflict,
  digest,
  reviewBalances,
  roster,
  type Db,
  type Context,
} from "@/lib/cabinet/register";
import { isWeek } from "@/lib/cabinet/leave";
import {
  referencePattern,
  batchCsv,
  BATCH_FORMAT,
  monthKey,
  type ImportReview,
  type CabinetRow,
} from "@/lib/cabinet/format";

type Op =
  | { kind: "link"; employeeId: string; reference: string; weekdays: string; updated: string }
  | { kind: "review"; raw: string }
  | { kind: "import"; raw: string; revision: string }
  | {
      kind: "save";
      month: string;
      revision: string;
      employeeId: string;
      code: string;
      amount: string;
      id?: string;
    }
  | { kind: "remove"; month: string; revision: string; id: string }
  | {
      kind: "prepare";
      month: string;
      revision: string;
      destination: string;
      reviewed: boolean;
      previous: number;
    }
  | { kind: "download" | "sent" | "checked"; month: string; id: string };
export type Reply =
  | { error: string }
  | { success: string; preview?: ImportReview; csv?: string; file?: string; id?: string };
const must = (v: unknown) => {
  if (typeof v !== "string" || !v.trim() || v.length > 150)
    throw new CabinetError("Valeur manquante ou invalide.");
  return v.trim();
};

async function execute(db: Db, ctx: Context, command: Op): Promise<Reply> {
  const { organizationId, userId } = ctx;
  function audit(
    entityType: string,
    entityId: string,
    action: string,
    metadata: Prisma.InputJsonObject = {},
  ) {
    return db.auditLog.create({
      data: {
        id: randomUUID(),
        organizationId,
        actorUserId: userId,
        entityType,
        entityId,
        action: "cabinet." + action,
        metadata,
      },
    });
  }
  if (command.kind === "link") {
    const employeeId = must(command.employeeId);
    const person = (await roster(db, organizationId)).find((p) => p.id === employeeId);
    if (!person || person.updated !== command.updated) throw conflict();
    const reference = must(command.reference).toUpperCase(),
      weekdays = command.weekdays;
    if (!referencePattern.test(reference))
      throw new CabinetError(
        "Matricule invalide. Utilisez 1 à 32 lettres ou chiffres. Les caractères point, tiret, barre oblique et tiret bas sont admis.",
      );
    if (typeof weekdays !== "string" || (weekdays && !isWeek(weekdays)))
      throw new CabinetError("Vérifiez les jours travaillés.");
    if (
      await db.cabinetProfile.findFirst({
        where: { organizationId, reference, employeeId: { not: employeeId } },
      })
    )
      throw new CabinetError("Ce matricule est déjà rattaché à un autre salarié de l’entreprise.");
    const data = { reference, weekdays: weekdays || null };
    await db.cabinetProfile.upsert({
      where: { organizationId_employeeId: { organizationId, employeeId } },
      create: { organizationId, employeeId, ...data },
      update: data,
    });
    await audit("Employee", employeeId, "linked");
    return { success: "Fiche enregistrée." };
  }
  if (command.kind === "review" || command.kind === "import") {
    const preview = await reviewBalances(db, organizationId, command.raw);
    if (command.kind === "review") return { success: "Contrôle terminé.", preview };
    if (preview.errors.length || preview.revision !== command.revision) throw conflict();
    if (!preview.values.length) return { success: "Ces soldes sont déjà enregistrés." };
    await db.cabinetBalance.createMany({
      data: preview.values.map((v) => ({
        ...v,
        asOf: new Date(v.asOf),
        organizationId,
        actorUserId: userId,
      })),
    });
    await audit("Organization", organizationId, "balances", { count: preview.values.length });
    return { success: "Relevé enregistré. Les compteurs sont disponibles dans l’espace salarié." };
  }
  if (!("month" in command) || !monthKey(command.month)) throw new CabinetError("Mois invalide.");
  const { month } = command;
  if (command.kind === "download" || command.kind === "sent" || command.kind === "checked") {
    const batch = await db.cabinetBatch.findFirst({
      where: {
        id: must(command.id),
        organizationId,
        month,
        ...(!ctx.payroll ? { includesPayroll: false } : {}),
      },
    });
    if (!batch) throw new CabinetError("Version inaccessible.");
    const csv = batchCsv(
      batch.id,
      month,
      batch.version,
      batch.destination,
      batch.payload as unknown as CabinetRow[],
    );
    if (batch.format !== BATCH_FORMAT || batch.checksum !== digest(csv))
      throw new CabinetError("Le fichier ne correspond pas à l’original archivé.");
    if (command.kind === "download") {
      await audit("CabinetBatch", batch.id, "download");
      return {
        success: "Téléchargement demandé. Aucune transmission automatique.",
        csv,
        file: "variables-" + month + "-v" + batch.version + ".csv",
      };
    }
    const current = await sheet(db, ctx, month);
    const row = current.history.find((h) => h.id === batch.id);
    if (!row) throw conflict();
    if (
      command.kind === "sent" &&
      (row.stage !== "DOWNLOAD" ||
        current.issues.length ||
        !row.current ||
        current.history[0].id !== batch.id)
    )
      throw new CabinetError("Téléchargez la dernière version à jour avant de confirmer la remise.");
    if (command.kind === "checked" && row.stage !== "SENT")
      throw new CabinetError("Confirmez d’abord la remise au cabinet.");
    await audit("CabinetBatch", batch.id, command.kind);
    return { success: command.kind === "sent" ? "Remise confirmée." : "Contrôle de l’import enregistré." };
  }
  if (command.kind !== "save" && command.kind !== "remove" && command.kind !== "prepare") throw conflict();
  const people = await roster(db, organizationId);
  const current = await sheet(db, ctx, month, people);
  if (current.revision !== command.revision) throw conflict();
  if (command.kind === "remove") {
    const id = must(command.id);
    const deleted = await db.cabinetVariable.deleteMany({ where: { organizationId, month, id } });
    if (!deleted.count) throw conflict();
    await audit("CabinetVariable", id, "removed", { month });
    return { success: "Variable retirée. Les versions précédentes sont conservées." };
  }
  if (command.kind === "save") {
    const { code, employeeId } = command;
    const def = getBulletinVariable(must(code));
    const person = people.find((p) => p.id === employeeId);
    if (
      !person ||
      person.hire.slice(0, 7) > month ||
      (person.until && person.until.slice(0, 7) < month) ||
      !def ||
      !entryTabOf(code)
    )
      throw new CabinetError("Vérifiez le salarié, son contrat et la rubrique.");
    const raw = must(command.amount);
    if (!/^\d{1,8}([.,]\d{1,2})?$/.test(raw))
      throw new CabinetError("Saisissez un nombre avec deux décimales au maximum.");
    const parsed = parseCellInput(raw, def.unit);
    if ("error" in parsed) throw new CabinetError(parsed.error);
    if (!parsed.value) throw new CabinetError("Saisissez une valeur supérieure à zéro.");
    const scope = { organizationId, employeeId, month, code };
    if (current.rows.some((r) => r.employeeId === employeeId && r.code === code && r.source === "Paie"))
      throw new CabinetError("Cette ligne provient de la paie. Corrigez la variable d’origine.");
    let id;
    if (command.id) {
      id = must(command.id);
      if (
        !(await db.cabinetVariable.updateMany({ where: { ...scope, id }, data: { amount: parsed.value } }))
          .count
      )
        throw conflict();
    } else {
      if (await db.cabinetVariable.findFirst({ where: scope }))
        throw new CabinetError("Cette variable existe déjà. Modifiez la ligne existante.");
      id = (await db.cabinetVariable.create({ data: { ...scope, amount: parsed.value } })).id;
    }
    await audit("CabinetVariable", id, "saved", { month });
    return { id, success: command.id ? "Variable corrigée." : "Variable ajoutée." };
  }
  const destination = must(command.destination);
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .,/'’_&()\-]{0,79}$/u.test(destination))
    throw new CabinetError("Vérifiez le nom du dossier destinataire.");
  if (command.reviewed !== true || current.issues.length || (!current.rows.length && !current.changes.length))
    throw new CabinetError("Vérifiez le contenu du mois avant de préparer le fichier.");
  if (current.history.length && current.destination !== destination)
    throw new CabinetError(
      "Le dossier destinataire doit rester identique pour comparer les versions du mois.",
    );
  const latest = current.history[0];
  if (latest?.current)
    return { success: "Le contenu est identique. La version existante est conservée.", id: latest.id };
  if ((latest?.version ?? 0) !== command.previous) throw conflict();
  if (
    !ctx.payroll &&
    (await db.cabinetBatch.count({ where: { organizationId, month, includesPayroll: true } }))
  )
    throw new CabinetError("L’historique de ce mois exige un accès à la paie.");
  const version = (latest?.version ?? 0) + 1,
    id = randomUUID();
  const checksum = digest(batchCsv(id, month, version, destination, current.rows));
  await db.cabinetBatch.create({
    data: {
      id,
      organizationId,
      version,
      month,
      revision: current.contentRevision,
      checksum,
      destination,
      format: BATCH_FORMAT,
      actorUserId: userId,
      payload: current.rows as unknown as Prisma.InputJsonArray,
      includesPayroll: current.payroll,
    },
  });
  await audit("CabinetBatch", id, "prepared", { count: current.rows.length, version, month });
  return { success: "Version " + version + " prête à télécharger.", id };
}

export async function cabinetAction(command: Op): Promise<Reply> {
  const member = await getCurrentMembership();
  if (!member || !isOrganizationAdmin(member)) return { error: "Accès réservé à l’équipe RH habilitée." };
  if (!(await cabinetAvailable())) return { error: "La mise à jour des données du cabinet est en attente." };
  const { organizationId, userId } = member;
  const payroll = (await getPayrollMembership())?.organizationId === organizationId;
  try {
    const reply = await prisma.$transaction(
      async (tx) => {
        if (command.kind !== "review") await lockPayrollAbsenceChanges(tx, organizationId);
        return execute(tx, { organizationId, userId, payroll }, command);
      },
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 25000 },
    );
    if (command.kind !== "review") {
      revalidatePath("/dashboard/cabinet");
      revalidatePath("/dashboard/absences");
      revalidatePath("/espace", "layout");
    }
    return reply;
  } catch (error) {
    if (error instanceof CabinetError) return { error: error.message };
    return { error: "L’opération n’a pas été confirmée. Actualisez le dossier puis réessayez." };
  }
}
