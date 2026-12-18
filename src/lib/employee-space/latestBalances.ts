import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bulletinFromSnapshot } from "@/lib/payroll/bulletin/prior-state";
import type { PaidLeaveBalances } from "@/lib/payroll/bulletin/types";

type ClosedBalance = { balances: PaidLeaveBalances; year: number; month: number };

// Un seul chargement pour le registre mensuel, avec le même choix de bulletin
// que dans le portail. Les calculs de paie restent côté serveur.
export async function closedBalances(
  db: Prisma.TransactionClient,
  organizationId: string,
  ids: string[],
  through?: string,
) {
  const result = new Map<string, ClosedBalance>();
  if (!ids.length) return result;
  const rows = await db.$queryRaw<
    { employeeId: string; calculationSnapshot: unknown; year: number; month: number }[]
  >`
   SELECT "employeeId","calculationSnapshot","year","month" FROM (
    SELECT c."employeeId",c."calculationSnapshot",p."year",p."month",
      ROW_NUMBER() OVER (PARTITION BY c."employeeId" ORDER BY p."year" DESC,p."month" DESC) AS position
    FROM "payroll_calculations" c
    JOIN "payroll_periods" p ON p."id" = c."payrollPeriodId" AND p."organizationId" = c."organizationId"
    WHERE c."organizationId" = ${organizationId} AND c."employeeId" IN (${Prisma.join(ids)}) AND p."status" = 'LOCKED'
    AND (${through ?? null}::date IS NULL OR (make_date(p."year",p."month",1) + INTERVAL '1 month - 1 day')::date <= ${through ?? null}::date)
   ) candidates WHERE position<=3 ORDER BY position
 `;
  for (const row of rows) {
    if (result.has(row.employeeId)) continue;
    const b = bulletinFromSnapshot(row.calculationSnapshot)?.paidLeave?.balancesAfter;
    if (b && [b.previousAcquired, b.previousTaken, b.currentAcquired, b.currentTaken].every(Number.isFinite))
      result.set(row.employeeId, { balances: b, year: Number(row.year), month: Number(row.month) });
  }
  return result;
}
export async function latestBalances(organizationId: string, employeeId: string) {
  return (await closedBalances(prisma, organizationId, [employeeId])).get(employeeId) ?? null;
}
