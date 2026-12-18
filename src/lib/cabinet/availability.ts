import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// En prévisualisation, la base peut ne pas avoir encore reçu la migration.
export async function cabinetAvailable(db: Prisma.TransactionClient = prisma) {
  const [row] = await db.$queryRaw<
    { ready: boolean }[]
  >`SELECT to_regclass('public.cabinet_profiles') IS NOT NULL
    AND to_regclass('public.cabinet_batches') IS NOT NULL
    AND to_regclass('public.cabinet_variables') IS NOT NULL
    AND to_regclass('public.cabinet_balances') IS NOT NULL AS ready`;
  return row?.ready === true;
}
