import { prisma } from "@/lib/prisma";
import { bulletinFromSnapshot } from "@/lib/payroll/bulletin/prior-state";
import type { PaidLeaveBalances } from "@/lib/payroll/bulletin/types";
export async function latestBalances(
  organizationId: string,
  employeeId: string,
): Promise<{ balances: PaidLeaveBalances; year: number; month: number } | null> {
  const rows = await prisma.$queryRaw<Array<{ calculationSnapshot: unknown; year: number; month: number }>>`
    SELECT c."calculationSnapshot", p."year", p."month"
    FROM "payroll_calculations" c
    JOIN "payroll_periods" p ON p."id" = c."payrollPeriodId" AND p."organizationId" = c."organizationId"
    WHERE c."organizationId" = ${organizationId} AND c."employeeId" = ${employeeId} AND p."status" = 'LOCKED'
    ORDER BY p."year" DESC, p."month" DESC
    LIMIT 3
  `;
  for (const row of rows) {
    const balances = bulletinFromSnapshot(row.calculationSnapshot)?.paidLeave?.balancesAfter;
    if (balances) return { balances, year: Number(row.year), month: Number(row.month) };
  }
  return null;
}
