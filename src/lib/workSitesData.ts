import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { toIsoDay } from "./payroll/bulletin/calendar";
import { type LocationMap, type LocationOption } from "./workSites";

export async function sitesReady(db: Prisma.TransactionClient = prisma) {
  const [row] = await db.$queryRaw<
    { ready: boolean }[]
  >`SELECT to_regclass('public.work_sites') IS NOT NULL AND to_regclass('public.site_assignments') IS NOT NULL AS ready`;
  return row?.ready === true;
}
export async function siteOptions(organizationId: string) {
  if (!(await sitesReady())) return [];
  return prisma.workSite.findMany({
    where: { organizationId, archivedOn: null },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
// Avec une liste de salariés, seuls les sites de ces fiches déjà autorisées sont lus.
export async function siteCalendar(
  organizationId: string,
  employeeIds?: string[],
  day?: string,
  db: Prisma.TransactionClient = prisma,
) {
  const history: LocationMap = {};
  const options: LocationOption[] = [];
  if (employeeIds?.length === 0 || !(await sitesReady(db))) return { history, options };
  const assignments = await db.siteAssignment.findMany({
    where: {
      organizationId,
      ...(employeeIds ? { employeeId: { in: employeeIds } } : { employee: { deletedAt: null } }),
      ...(day ? { since: { lte: new Date(day) } } : {}),
    },
    select: { employeeId: true, since: true, siteId: true, site: { select: { archivedOn: true, name: true } } },
    orderBy: { since: "desc" },
  });
  const map = new Map<string, LocationOption>();
  for (const a of assignments) {
    if (day && history[a.employeeId]) continue;
    const closed = a.site?.archivedOn ? toIsoDay(a.site.archivedOn) : null;
    (history[a.employeeId] ??= []).push({ from: toIsoDay(a.since), siteId: a.siteId, closed });
    if (a.site && a.siteId && (!day || !closed || closed > day))
      map.set(a.siteId, { id: a.siteId, name: a.site.name, archived: !!closed });
  }
  if (!employeeIds) {
    const sites = await db.workSite.findMany({
      where: { organizationId, archivedOn: null },
      select: { id: true, name: true },
    });
    for (const item of sites) map.set(item.id, item);
  }
  options.push(...[...map.values()].sort((a, b) => a.name.localeCompare(b.name, "fr")));
  return { history, options };
}
