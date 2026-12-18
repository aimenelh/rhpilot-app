import { PageTop, Icon } from "@/components/atelier/Studio";
import { Reminders } from "./Reminders";
import "../settings.css";
export const metadata = { title: "Rappels automatiques" };
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export default async function NotificationsConfigPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  const canEditOrganization = membership.accessRole === "OWNER" || membership.accessRole === "ADMIN";
  if (!canEditOrganization) redirect("/dashboard/configuration");
  const reminderRules = await prisma.reminderRule.findMany({
    where: { organizationId: membership.organizationId },
    orderBy: { daysBeforeDue: "desc" },
  });
  return (
    <>
      <PageTop title="Rappels" icon="bell">
        <Link className="textAction" href="/dashboard/configuration">
          <Icon name="left" /> Configuration
        </Link>
      </PageTop>
      <div id="board">
        <div className="office settingsDesk">
          <div className="officeTitle">
            <h2>Rappels automatiques</h2>
          </div>
          <p className="cfgLead">
            Prévenez par e-mail les personnes concernées lorsqu’une étape du parcours RH approche de son échéance.
          </p>
          <Reminders
            reminders={reminderRules.map(({ id, daysBeforeDue, notifyAssignee, notifyManager }) => ({
              id,
              daysBeforeDue,
              notifyAssignee,
              notifyManager,
            }))}
          />
          <Link className="cfgLink" href="/dashboard/notifications">
            Gérer mes résumés personnels <Icon name="arrow" />
          </Link>
        </div>
      </div>
    </>
  );
}
