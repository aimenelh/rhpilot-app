import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toIsoDay } from "@/lib/payroll/bulletin/calendar";
import { dateKey } from "@/lib/pilotPlanning";
import { sitesReady } from "@/lib/workSitesData";

export const employeeSelection = {
  id: true,
  firstName: true,
  lastName: true,
  position: true,
  hireDate: true,
  contractEndDate: true,
  siteAssignments: {
    orderBy: { since: "desc" },
    select: { since: true, siteId: true, revision: true, site: { select: { archivedOn: true } } },
  },
} satisfies Prisma.EmployeeSelect;
export function staffItem(p: Prisma.EmployeeGetPayload<{ select: typeof employeeSelection }>) {
  const from = dateKey(p.hireDate),
    until = p.contractEndDate ? dateKey(p.contractEndDate) : null;
  return {
    id: p.id,
    name: p.firstName + " " + p.lastName,
    position: p.position,
    from,
    until,
    stamp: createHash("sha256")
      .update(JSON.stringify([from, until, p.siteAssignments]))
      .digest("hex"),
    moves: p.siteAssignments.map((m) => ({
      from: toIsoDay(m.since),
      siteId: m.siteId,
      closed: m.site?.archivedOn ? toIsoDay(m.site.archivedOn) : null,
    })),
  };
}
export async function siteWorkspace(organizationId: string) {
  if (!(await sitesReady())) return null;
  const [sites, people] = await prisma.$transaction(
    [
      prisma.workSite.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
      prisma.employee.findMany({
        where: { organizationId, deletedAt: null },
        select: employeeSelection,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return {
    sites: sites.map(({ id, name, siret, city, address, postcode, archivedOn, revision }) => ({
      id,
      name,
      siret,
      city,
      address,
      postcode,
      archived: !!archivedOn,
      revision,
    })),
    staff: people.map(staffItem),
    today: dateKey(new Date()),
  };
}
export type SiteView = NonNullable<Awaited<ReturnType<typeof siteWorkspace>>>;
export type SiteRecord = SiteView["sites"][number];
export type StaffItem = SiteView["staff"][number];
export type SiteCommand =
  | {
      op: "save";
      id?: string;
      revision?: string;
      name: string;
      address: string;
      postcode: string;
      city: string;
      siret: string;
    }
  | { op: "archive" | "restore"; id: string; revision: string }
  | { op: "assign" | "cancel"; people: { id: string; stamp: string }[]; date: string; siteId: string | null };
