import Link from "next/link";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { dateKey, addDays } from "@/lib/pilotPlanning";
import "../configuration/settings.css";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserDisplayName } from "@/lib/displayName";
import { sendDigestsNow, updateNotificationPreference } from "./actions";

export const metadata = { title: "Notifications" };

const TYPE_LABELS: Record<string, string> = {
  digest_daily: "Résumé quotidien",
  digest_weekly: "Résumé hebdomadaire",
  manual_reminder: "Rappel manuel",
};

function notificationTypeLabel(type: string) {
  if (type.startsWith("reminder_rule_")) return "Relance automatique";
  return TYPE_LABELS[type] ?? "Notification";
}

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(date);
}

export default async function NotificationsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  const organizationWide = membership.accessRole === "OWNER" || membership.accessRole === "ADMIN";

  const notifications = await prisma.notification.findMany({
    where: {
      organizationId: membership.organizationId,
      ...(membership.accessRole === "OWNER" || membership.accessRole === "ADMIN"
        ? {}
        : { recipientMembershipId: membership.id }),
    },
    include: {
      recipientMembership: { include: { user: true } },
      sentByUser: true,
    },
    orderBy: { sentAt: "desc" },
    take: 50,
  });

  const today = dateKey(new Date());
  const groups = [
    { label: "Aujourd’hui", items: notifications.filter((n) => dateKey(n.sentAt) === today) },
    {
      label: "Les 7 jours précédents",
      items: notifications.filter((n) => dateKey(n.sentAt) < today && dateKey(n.sentAt) >= addDays(today, -7)),
    },
    { label: "Plus ancien", items: notifications.filter((n) => dateKey(n.sentAt) < addDays(today, -7)) },
  ];
  return (
    <>
      <PageTop title="Notifications" icon="bell">
        <Link className="textAction" href="/dashboard/configuration">
          <Icon name="left" /> Configuration
        </Link>
      </PageTop>
      <div id="board">
        <div className="office settingsDesk">
          <div className="officeTitle">
            <h2>Mon résumé par e-mail</h2>
          </div>
          <p className="cfgLead">
            {organizationWide
              ? "Retrouvez les tâches de votre entreprise"
              : "Retrouvez vos tâches et celles qui concernent les salariés que vous encadrez"}{" "}
            en retard ou prévues dans les sept prochains jours.
          </p>
          <form action={updateNotificationPreference} className="cfgRow cfgTools">
            <select
              aria-label="Fréquence de mon résumé"
              name="notificationFrequency"
              defaultValue={membership.notificationFrequency}
            >
              <option value="DAILY">Chaque matin</option>
              <option value="WEEKLY">Chaque lundi</option>
              <option value="OFF">Aucun envoi automatique</option>
            </select>
            <button className="cfgBtn primary">Enregistrer</button>
          </form>
          <div className="cfgActions">
            <form action={sendDigestsNow}>
              <button className="cfgLink">
                Recevoir mon résumé maintenant <Icon name="mail" />
              </button>
            </form>
            {organizationWide ? (
              <Link className="cfgBtn" href="/dashboard/configuration/notifications">
                Rappels de l’équipe <Icon name="right" />
              </Link>
            ) : null}
          </div>
          <section className="cfgGroup">
            <h3>{organizationWide ? "Historique des envois de l’équipe" : "Mes derniers envois"}</h3>
            {!notifications.length ? <p className="cfgEmpty">Aucun envoi pour le moment.</p> : null}
            {groups
              .filter((g) => g.items.length)
              .map((g) => (
                <details key={g.label} className="cfgModel" open={g.label === "Aujourd’hui"}>
                  <summary>
                    {g.label} · {g.items.length}
                  </summary>
                  {g.items.map((n) => (
                    <div key={n.id} className="cfgRow">
                      <div className="cfgGrow">
                        <b>{n.subject}</b>
                        <small>
                          {notificationTypeLabel(n.type)} · {getUserDisplayName(n.recipientMembership.user)}
                        </small>
                        <small>
                          {formatDateTime(n.sentAt)}
                          {n.sentByUser ? " · par " + getUserDisplayName(n.sentByUser) : ""}
                        </small>
                      </div>
                      <span className={n.delivered ? "cfgGood" : "cfgWarn"}>
                        {n.delivered ? "Envoyé" : "Échec de l’envoi"}
                      </span>
                    </div>
                  ))}
                </details>
              ))}
          </section>
        </div>
      </div>
    </>
  );
}
