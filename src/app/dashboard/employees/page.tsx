import { siteCalendar } from "@/lib/workSitesData";
import { locationOn } from "@/lib/workSites";
import { Directory } from "@/components/atelier/Directory";
import { Icon, dateText } from "@/components/atelier/Studio";
import { dateKey } from "@/lib/pilotPlanning";
import { isProbationHistoricalAtEntry } from "@/lib/probationTracking";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserDisplayName } from "@/lib/displayName";
import { anonymizeEmployee, archiveEmployee, reactivateEmployee } from "./actions";
import { AnonymizeEmployeeButton } from "@/components/employees/AnonymizeEmployeeButton";
import { generateDemoOrganization, archiveAllEmployees } from "./demoActions";
import { DemoOrgSubmitButton } from "./DemoOrgSubmitButton";
import { ArchiveAllButton } from "@/components/employees/ArchiveAllButton";
import { EmployeeRowMenu } from "@/components/employees/EmployeeRowMenu";
import { employeeAccessWhere, eventAccessWhere, taskAccessWhere, isOrganizationAdmin } from "@/lib/accessPolicy";

export const metadata = { title: "Salariés" };

export const dynamic = "force-dynamic";

export default async function EmployeesPage({ searchParams }: { searchParams: { status?: string; q?: string; site?:string } }) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");

  const status = searchParams.status === "archived" ? "archived" : "active";
  const query = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const canManageBulkData = isOrganizationAdmin(membership);

  const employees = await prisma.employee.findMany({
    where: {
      organizationId: membership.organizationId,
      deletedAt: status === "archived" ? { not: null } : null,
      ...employeeAccessWhere(membership),
    },
    include: {
      managerMembership: { include: { user: true } },
      events: {
        where: { organizationId: membership.organizationId, deletedAt: null, ...eventAccessWhere(membership) },
        select: {
          eventTemplate: { select: { label: true, key: true } },
          tasks: { where: taskAccessWhere(membership), select: { status: true } },
        },
      },
    },
    orderBy: status === "archived" ? { deletedAt: "desc" } : [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
  });

  const archived = status === "archived";
  const today=dateKey(new Date());
  const sites = await siteCalendar(
    membership.organizationId,
    canManageBulkData && !archived ? undefined : employees.map((e) => e.id),
    today,
  );
  const rows = employees.map((e) => {
    const name = e.firstName + " " + e.lastName;
    const events = e.events.filter(
      (v) => v.eventTemplate.key !== "fin_periode_essai" || !isProbationHistoricalAtEntry(e),
    );
    const open = events.filter((v) => v.tasks.some((t) => t.status !== "DONE" && t.status !== "CANCELLED"));
    return {
      id: e.id,
      name,
      siteId:locationOn(sites.history[e.id],today),
      job: e.position || "Poste non renseigné",
      manager: e.managerMembership ? getUserDisplayName(e.managerMembership.user) : "—",
      contract:
        e.contractType === "APPRENTISSAGE"
          ? "Apprentissage"
          : e.contractType === "PROFESSIONNALISATION"
            ? "Professionnalisation"
            : e.contractType || "—",
      date: dateText(dateKey(e.deletedAt || e.hireDate), { day: "numeric", month: "short", year: "numeric" }),
      track: archived
        ? "Archivé"
        : open.length === 1
          ? open[0].eventTemplate.label
          : open.length
            ? open.length + " en cours"
            : events.length
              ? "Terminé"
              : "Aucun en cours",
      tint: open[0]?.eventTemplate.label || "contrat",
      menu: !canManageBulkData ? null : archived ? (
        <>
          <form action={reactivateEmployee.bind(null, e.id)}>
            <button type="submit">Réactiver</button>
          </form>
          {e.firstName !== "Salarié" || !e.lastName.startsWith("anonymisé") ? (
            <AnonymizeEmployeeButton action={anonymizeEmployee.bind(null, e.id)} employeeName={name} />
          ) : null}
        </>
      ) : (
        <EmployeeRowMenu employeeId={e.id} employeeName={name} archiveAction={archiveEmployee.bind(null, e.id)} />
      ),
    };
  });
  return (
    <>
      <div id="tools">
        <div className="titlebar row between">
          <div className="row heading">
            <h2>{archived ? "Salariés archivés" : "Salariés"}</h2>
            <span className="smallOrg">{membership.organization.name}</span>
          </div>
          {canManageBulkData ? (
            <div className="row actions">
              <Link
                href="/dashboard/employees/import"
                className="tool"
                aria-label="Importer des salariés"
                title="Importer"
              >
                <Icon name="download" />
              </Link>
              <Link
                href="/dashboard/employees/new"
                className="add"
                data-tour="add-employee"
                aria-label="Ajouter un salarié"
              >
                <Icon name="plus" />
                <span>Ajouter un salarié</span>
              </Link>
            </div>
          ) : null}
        </div>
      </div>
      <div id="board">
        <Directory sites={sites.options} initialSite={searchParams.site} archived={archived} rows={rows} query={query}>
          {canManageBulkData&&!archived?<Link className="textAction" href="/dashboard/configuration/sites">Sites <Icon name="right"/></Link>:null}
          <Link href={"/dashboard/employees" + (archived ? "" : "?status=archived")} className="textAction">
            {archived ? "Actifs" : "Archivés"} <Icon name="right" />
          </Link>
        </Directory>
        {canManageBulkData && !archived ? (
          <div className="studioFoot">
            {employees.length ? (
              <details>
                <summary>Gestion groupée</summary>
                <ArchiveAllButton action={archiveAllEmployees} count={employees.length} />
              </details>
            ) : (
              <form action={generateDemoOrganization}>
                <DemoOrgSubmitButton />
              </form>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}
