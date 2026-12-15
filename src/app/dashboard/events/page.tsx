import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { getUserDisplayName } from "@/lib/displayName";
import { isProbationHistoricalAtEntry } from "@/lib/probationTracking";
import { eventAccessWhere, taskAccessWhere, isOrganizationAdmin } from "@/lib/accessPolicy";
import { dateKey } from "@/lib/pilotPlanning";
import { JourneyBoard } from "./JourneyBoard";
import "./planning.css";

export const metadata = { title: "Parcours" };

export const dynamic = "force-dynamic";

export default async function EventsPage({ searchParams }: { searchParams: { q?: string } }) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");

  const query = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const canBulkTrigger = isOrganizationAdmin(membership);

  const fetchedEvents = await prisma.employeeEvent.findMany({
    where: {
      organizationId: membership.organizationId,
      employee: { deletedAt: null },
      deletedAt: null,
      // AND : la recherche (un OR) ne doit jamais remplacer le filtre d'accès (un OR aussi).
      AND: [
        eventAccessWhere(membership),
        query
          ? {
              OR: [
                { employee: { firstName: { contains: query, mode: "insensitive" } } },
                { employee: { lastName: { contains: query, mode: "insensitive" } } },
                { eventTemplate: { label: { contains: query, mode: "insensitive" } } },
              ],
            }
          : {},
      ],
    },
    include: {
      employee: true,
      eventTemplate: true,
      tasks: {
        where: taskAccessWhere(membership),
        orderBy: [{ stepOrder: "asc" }, { id: "asc" }],
        include: {
          _count: { select: { attachments: true } },
          assignedMembership: { select: { user: { select: { firstName: true, lastName: true, email: true } } } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const events = fetchedEvents.filter(
    (event) => !(event.eventTemplate.key === "fin_periode_essai" && isProbationHistoricalAtEntry(event.employee)),
  );

  const rows = events.map((event) => ({
    id: event.id,
    person: event.employee.id,
    name: [event.employee.firstName, event.employee.lastName].join(" "),
    key: event.eventTemplate.key,
    title: event.eventTemplate.label,
    start: dateKey(event.triggerDate),
    stages: event.tasks.map((t) => ({
      id: t.id,
      label: t.label,
      date: dateKey(t.dueDate),
      updated: t.updatedAt.toISOString(),
      status: t.status,
      assigned: t.assignedMembership ? getUserDisplayName(t.assignedMembership.user) : null,
      proof: t.proofRequired,
      attached: t._count.attachments > 0,
      deadlineType: t.deadlineType,
    })),
  }));
  return (
    <div className="rhp-board">
      <div className="rhp-heading">
        <h1>Parcours RH</h1>
        <form method="get" role="search">
          <Input
            type="search"
            name="q"
            aria-label="Rechercher un parcours"
            defaultValue={query}
            placeholder="Salarié ou parcours"
          />
          {query && <Link href="/dashboard/events">Effacer</Link>}
        </form>
        {canBulkTrigger && (
          <Link href="/dashboard/events/bulk-trigger">
            <Button variant="secondary">Déclencher en masse</Button>
          </Link>
        )}
      </div>
      {rows.length ? (
        <JourneyBoard key={query} rows={rows} today={dateKey(new Date())} canEdit={canBulkTrigger} />
      ) : (
        <p className="py-10 text-ink-soft">
          {query ? "Aucun parcours trouvé pour cette recherche." : "Aucun parcours actif."}{" "}
          <Link className="underline" href="/dashboard/employees">
            Voir les salariés
          </Link>
        </p>
      )}
    </div>
  );
}
