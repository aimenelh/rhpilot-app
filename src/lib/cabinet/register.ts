import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { toIsoDay } from "@/lib/payroll/bulletin/calendar";
import { dateKey } from "@/lib/pilotPlanning";
import { parseBalances, type Person, type ImportReview } from "./format";

export type Db = Prisma.TransactionClient;
export type Context = { organizationId: string; userId: string; payroll: boolean };
export const digest = (data: unknown) =>
  createHash("sha256")
    .update(typeof data === "string" ? data : JSON.stringify(data))
    .digest("hex");
export class CabinetError extends Error {}
export const conflict = () =>
  new CabinetError("Les données ont changé. Actualisez la page avant de recommencer.");

export async function roster(db: Db, organizationId: string): Promise<Person[]> {
  const people = await db.employee.findMany({
    where: { organizationId, deletedAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      position: true,
      hireDate: true,
      contractEndDate: true,
      isDemoData: true,
      cabinetProfiles: {
        where: { organizationId },
        select: { reference: true, weekdays: true, updatedAt: true },
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
  });
  return people.map((p) => {
    const current = p.cabinetProfiles[0],
      hire = toIsoDay(p.hireDate);
    return {
      id: p.id,
      name: p.firstName + " " + p.lastName,
      hire,
      until: p.contractEndDate ? toIsoDay(p.contractEndDate) : null,
      hint: [p.position, hire.split("-").reverse().join("/"), "n° " + p.id.slice(-6)]
        .filter(Boolean)
        .join(" · "),
      demo: p.isDemoData,
      reference: current?.reference ?? "",
      weekdays: current?.weekdays ?? "",
      updated: current?.updatedAt.toISOString() ?? "",
    };
  });
}
export async function balancesFor(db: Db, organizationId: string, ids: string[]) {
  const rows = await db.cabinetBalance.findMany({
    where: { organizationId, employeeId: { in: ids } },
    orderBy: [{ asOf: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    distinct: ["employeeId"],
  });
  return new Map(
    rows.map((row) => [
      row.employeeId,
      {
        id: row.id,
        asOf: toIsoDay(row.asOf),
        unit: row.unit,
        companyWeek: row.companyWeek,
        remaining: Number(row.remaining),
        accruing: row.accruing === null ? null : Number(row.accruing),
      },
    ]),
  );
}
export async function reviewBalances(db: Db, organizationId: string, raw: string): Promise<ImportReview> {
  const people = await roster(db, organizationId);
  const { errors, values } = parseBalances(raw, organizationId, people, dateKey(new Date()));
  const saved = await balancesFor(
    db,
    organizationId,
    values.map((v) => v.employeeId),
  );
  const pending = values.filter((v) => {
    const old = saved.get(v.employeeId);
    if (!old) return true;
    if (old.asOf > v.asOf) errors.push(v.reference + " · Un relevé plus récent existe déjà.");
    return (
      old.asOf !== v.asOf ||
      old.unit !== v.unit ||
      old.remaining !== v.remaining ||
      old.accruing !== v.accruing ||
      old.companyWeek !== v.companyWeek
    );
  });
  return {
    errors,
    values: pending,
    unchanged: values.length - pending.length,
    revision: digest([organizationId, values, values.map((v) => saved.get(v.employeeId)?.id)]),
  };
}
