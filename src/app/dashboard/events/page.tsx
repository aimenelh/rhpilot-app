import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { Input } from "@/components/ui/Field";
import { getUserDisplayName } from "@/lib/displayName";
import { isProbationHistoricalAtEntry } from "@/lib/probationTracking";
import { eventAccessWhere, taskAccessWhere, isOrganizationAdmin } from "@/lib/accessPolicy";
import { dateKey } from "@/lib/pilotPlanning";
import { JourneyBoard, NewJourney } from "./JourneyBoard";
import "./planning.css";

export const metadata = { title: "Parcours" };

export const dynamic = "force-dynamic";

export default async function EventsPage({ searchParams }: { searchParams: { q?: string; jour?: string } }) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");

  const query = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
  const canBulkTrigger = isOrganizationAdmin(membership);
  const day =
    typeof searchParams.jour === "string" && searchParams.jour.length === 10 && parseIsoDateOnly(searchParams.jour)
      ? searchParams.jour
      : undefined;
  const employees = canBulkTrigger
    ? await prisma.employee.findMany({
        where: { organizationId: membership.organizationId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, position: true },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
      })
    : [];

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
          {day && <input type="hidden" name="jour" value={day} />}
          <Input
            type="search"
            name="q"
            aria-label="Rechercher un parcours"
            defaultValue={query}
            placeholder="Salarié ou parcours"
          />
          {query && <Link href="/dashboard/events">Effacer</Link>}
        </form>
        {canBulkTrigger && <NewJourney people={employees} />}
      </div>
      {rows.length ? (
        <JourneyBoard
          key={JSON.stringify([query, day])}
          day={day}
          rows={rows}
          today={dateKey(new Date())}
          canEdit={canBulkTrigger}
        />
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
