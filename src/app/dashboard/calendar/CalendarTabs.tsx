import Link from "next/link";
import { Icon } from "@/components/atelier/Studio";
export function CalendarTabs({ day, active }: { day: string; active: "month" | "attendance" }) {
  return (
    <nav className="tabs sixTabs calendarTabs" aria-label="Vues du calendrier">
      <Link
        className="studioTab"
        href={"/dashboard/calendar?month=" + day.slice(0, 7) + "&day=" + day}
        aria-current={active === "month" ? "page" : undefined}
      >
        <Icon name="calendar" />
        Mois
      </Link>
      <Link
        className="studioTab"
        href={"/dashboard/calendar/presences?date=" + day}
        aria-current={active === "attendance" ? "page" : undefined}
      >
        <Icon name="users" />
        Présences
      </Link>
    </nav>
  );
}
