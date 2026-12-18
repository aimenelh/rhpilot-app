import { PageTop, Icon } from "@/components/atelier/Studio";
import { Models } from "./Models";
import "../settings.css";
export const metadata = { title: "Modèles de parcours" };
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export default async function ParcoursConfigPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  const canEditOrganization = membership.accessRole === "OWNER" || membership.accessRole === "ADMIN";
  if (!canEditOrganization) redirect("/dashboard/configuration");
  const [eventTemplates, overrides] = await Promise.all([
    prisma.eventTemplate.findMany({
      where: { archivedAt: null },
      include: { taskTemplates: { where: { archivedAt: null }, orderBy: { stepOrder: "asc" } } },
      orderBy: { label: "asc" },
    }),
    prisma.taskTemplateOverride.findMany({ where: { organizationId: membership.organizationId } }),
  ]);
  const overrideByTaskTemplateId = new Map(overrides.map((o) => [o.taskTemplateId, o]));
  const models = eventTemplates.map((m) => ({
    id: m.id,
    name: m.label,
    steps: m.taskTemplates.map((t) => {
      const o = overrideByTaskTemplateId.get(t.id);
      return {
        id: t.id,
        label: t.label,
        offset: t.dueOffsetDays,
        override: o
          ? { id: o.id, removed: o.action === "REMOVED", label: o.label, offset: o.dueOffsetDays }
          : undefined,
      };
    }),
  }));
  return (
    <>
      <PageTop icon="route" title="Parcours RH">
        <Link className="textAction" href="/dashboard/configuration">
          <Icon name="left" /> Configuration
        </Link>
      </PageTop>
      <div id="board">
        <div className="office settingsDesk">
          <div className="officeTitle">
            <h2>Modèles de parcours</h2>
          </div>
          <p className="cfgLead">
            Ouvrez un modèle pour voir ses étapes. Les délais sont calculés à partir de la date de l’événement.
          </p>
          <details>
            <summary>Comment modifier un modèle ?</summary>
            <p>
              Modifiez une étape dans un parcours existant et cochez l’option pour appliquer ce changement aux
              prochains parcours. Les autres parcours déjà créés restent inchangés.
            </p>
            <Link className="cfgLink" href="/dashboard/events">
              Ouvrir les parcours <Icon name="arrow" />
            </Link>
          </details>
          <Models models={models} />
        </div>
      </div>
    </>
  );
}
