import Link from "next/link";
import { Icon } from "@/components/atelier/Studio";
export function CalendarTabs({
  day,
  active,
  site,
}: {
  day: string;
  site?: string;
  active: "month" | "attendance";
}) {
  const filter = site ? "&site=" + encodeURIComponent(site) : "";
  return (
    <nav className="tabs sixTabs calendarTabs" aria-label="Vues du calendrier">
      <Link
        className="studioTab"
        href={"/dashboard/calendar?month=" + day.slice(0, 7) + "&day=" + day + filter}
        aria-current={active === "month" ? "page" : undefined}
      >
        <Icon name="calendar" />
        Mois
      </Link>
      <Link
        className="studioTab"
        href={"/dashboard/calendar/presences?date=" + day + filter}
        aria-current={active === "attendance" ? "page" : undefined}
      >
        <Icon name="users" />
        Présences
      </Link>
    </nav>
  );
}
