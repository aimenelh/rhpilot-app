import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTop, Icon, Face } from "@/components/atelier/Studio";
import { getUserDisplayName } from "@/lib/displayName";
import { getCurrentMembership } from "@/lib/auth";
import { canUsePayroll } from "@/lib/payrollAccess";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Configuration" };

export const dynamic = "force-dynamic";

export default async function ConfigurationPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");

  const canManageData = membership.accessRole === "OWNER" || membership.accessRole === "ADMIN";
  let organization: { conventionCollective: string | null } | null = null;
  let eventTemplateCount = 0;
  let overrideCount = 0;
  let reminderRuleCount = 0;

  if (canManageData) {
    [organization, eventTemplateCount, overrideCount, reminderRuleCount] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: membership.organizationId },
        select: { conventionCollective: true },
      }),
      prisma.eventTemplate.count({ where: { archivedAt: null } }),
      prisma.taskTemplateOverride.count({ where: { organizationId: membership.organizationId } }),
      prisma.reminderRule.count({ where: { organizationId: membership.organizationId } }),
    ]);
  }

  const organizationSectionIncomplete =
    !membership.functionalRole || (canManageData && !organization?.conventionCollective);

  const people = canManageData
    ? await prisma.membership.findMany({
        where: { organizationId: membership.organizationId, deletedAt: null },
        select: { id: true, user: { select: { firstName: true, lastName: true, email: true } } },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const settings = [
    [
      "/dashboard/configuration/organisation",
      "Organisation",
      organizationSectionIncomplete ? "Informations à compléter" : membership.organization.name,
    ],
    ...(canManageData
      ? [
          [
            "/dashboard/configuration/parcours",
            "Parcours RH",
            eventTemplateCount + " modèles · " + overrideCount + " personnalisations",
          ],
          ["/dashboard/regles", "Règles de congés", "Périodes, délais et priorités"],
          ["/dashboard/configuration/notifications", "Notifications", reminderRuleCount + " règles de rappel"],
          ["/dashboard/obligations", "Obligations RH", "Suivi des échéances"],
          ["/dashboard/billing", "Facturation", "Abonnement et factures"],
          ...(canUsePayroll(membership) ? [["/dashboard/payroll", "Paie", "Profils et variables"]] : []),
        ]
      : []),
    ["/dashboard/configuration/a-propos", "À propos", "RH Pilot"],
    ["/dashboard/help", "Aide", "Contacter l’équipe"],
  ];
  return (
    <>
      <PageTop icon="sliders" title="Configuration" />
      <div id="board">
        <div className="office config">
          <div className="officeTitle">
            <h2>Mon entreprise</h2>
          </div>
          <div className="settingsBody">
            <section>
              {settings.map(([url, label, hint]) => (
                <Link className="quickRow" key={url} href={url}>
                  <span>
                    <b>{label}</b>
                    <small>{hint}</small>
                  </span>
                  <Icon name="right" />
                </Link>
              ))}
              {canManageData ? (
                <details className="studioSetup">
                  <summary>Importer et exporter</summary>
                  <div className="studioLinks">
                    <Link href="/dashboard/employees/import">
                      Importer les salariés
                      <Icon name="right" />
                    </Link>
                    <a href="/api/export/employees">
                      Exporter les salariés <Icon name="download" />
                    </a>
                    <a href="/api/export/organization">
                      Exporter l’organisation
                      <Icon name="download" />
                    </a>
                  </div>
                </details>
              ) : null}
            </section>
            <aside>
              <h3>{canManageData ? "Équipe RH" : "Mon compte"}</h3>
              {people.map((p) => (
                <div className="row" key={p.id}>
                  <Face id={p.id} size={42} />
                  {getUserDisplayName(p.user)}
                </div>
              ))}
              {canManageData ? (
                <Link className="textAction" href="/dashboard/team">
                  Gérer les membres <Icon name="arrow" />
                </Link>
              ) : null}
              <Link className="textAction" href="/dashboard/notifications">
                Mes notifications <Icon name="bell" />
              </Link>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}
