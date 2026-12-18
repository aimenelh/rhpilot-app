import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin, taskAccessWhere } from "@/lib/accessPolicy";
import { ACTIVE_TASK_SCOPE } from "@/lib/activeTaskScope";
import { parseIsoDateOnly } from "@/lib/dateOnly";
import { dateKey, asDay, addDays } from "@/lib/pilotPlanning";
import { getMonthGrid, parseMonthParam, monthParam, MONTH_LABELS, WEEKDAY_LABELS } from "@/lib/calendar";
import { parisDayWindow } from "@/lib/parisDate";
import { getUserDisplayName } from "@/lib/displayName";
import { isAiEnabled } from "@/lib/ai";
import { PageTop, Icon, Face, theme, symbol, longDay, dateText } from "@/components/atelier/Studio";
import { SiteFilter } from "@/components/atelier/SiteFilter";
import { siteCalendar } from "@/lib/workSitesData";
import { atSite, filterSite } from "@/lib/workSites";
import { CalendarTabs } from "./CalendarTabs";
import { paletteFor } from "@/lib/presence";
import { MonthSummaryButton } from "./MonthSummaryButton";
export const metadata = { title: "Calendrier" };
export const dynamic = "force-dynamic";
type Query = { site?: string; month?: string; view?: string; day?: string; category?: string };
export default async function CalendarPage({ searchParams: q }: { searchParams: Query }) {
  const m = await getCurrentMembership();
  if (!m) redirect("/dashboard");
  const admin = isOrganizationAdmin(m);
  const today = dateKey(new Date());
  const raw =
    typeof q.month === "string" && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(q.month) ? q.month : today.slice(0, 7);
  const { year, month } = parseMonthParam(raw);
  const selected =
    typeof q.day === "string" && q.day.startsWith(raw + "-") && q.day.length === 10 && parseIsoDateOnly(q.day)
      ? q.day
      : today.startsWith(raw)
        ? today
        : raw + "-01";
  const grid = getMonthGrid(year, month)
    .flat()
    .map((d) => ({
      inMonth: d.isCurrentMonth,
      key: monthParam(d.date.getFullYear(), d.date.getMonth()) + "-" + String(d.date.getDate()).padStart(2, "0"),
    }));
  const from = grid[0].key,
    to = grid[grid.length - 1].key;
  const view = q.view === "mine" ? "mine" : q.view === "off" && admin ? "off" : q.view === "todo" ? "todo" : "all";
  const category = typeof q.category === "string" ? q.category : "";
  const base = {
    organizationId: m.organizationId,
    AND: [ACTIVE_TASK_SCOPE, taskAccessWhere(m)],
    ...(view === "mine" ? { assignedMembershipId: m.id } : {}),
  };
  const [tasks, leaves, late, locations] = await Promise.all([
    prisma.task.findMany({
      where: {
        ...base,
        dueDate: { gte: parisDayWindow(asDay(from)).start, lt: parisDayWindow(asDay(addDays(to, 1))).start },
        status: { not: "CANCELLED" },
      },
      select: {
        id: true,
        label: true,
        dueDate: true,
        status: true,
        assignedMembership: { select: { user: { select: { firstName: true, lastName: true, email: true } } } },
        employeeEvent: {
          select: {
            id: true,
            employee: { select: { id: true, firstName: true, lastName: true } },
            eventTemplate: { select: { label: true } },
          },
        },
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    }),
    admin && view !== "mine"
      ? prisma.absence.findMany({
          where: {
            organizationId: m.organizationId,
            employee: { deletedAt: null },
            status: { not: "REJECTED" },
            startDate: { lte: asDay(to) },
            endDate: { gte: asDay(from) },
          },
          select: {
            id: true,
            type: true,
            employeeId: true,
            employee: { select: { firstName: true, lastName: true } },
            startDate: true,
            endDate: true,
            returnDate: true,
            returnReasonCode: true,
            status: true,
          },
          orderBy: { startDate: "asc" },
        })
      : Promise.resolve([]),
    prisma.task.count({
      where: {
        ...base,
        status: { notIn: ["CANCELLED", "DONE"] },
        dueDate: { lt: parisDayWindow(asDay(today)).start },
      },
    }),
    admin ? siteCalendar(m.organizationId) : null,
  ]);
  const site = filterSite(q.site, locations?.options ?? []);
  const isHere = (id: string, d: string) => atSite(locations?.history[id], d, site);
  const ordered = tasks
    .map((t) => ({ ...t, day: dateKey(t.dueDate) }))
    .filter(
      (t) =>
        isHere(t.employeeEvent.employee.id, t.day) &&
        view !== "off" &&
        (!category || category === t.employeeEvent.eventTemplate.label) &&
        (view !== "todo" || t.status !== "DONE"),
    );
  const eventList = (d: string) => [
    ...ordered
      .filter((t) => d === t.day)
      .map((t) => {
        const e = t.employeeEvent.employee;
        return {
          id: t.id,
          employee: e.id,
          name: e.firstName + " " + e.lastName,
          first: e.firstName,
          label:
            t.label +
            (t.status === "DONE" ? " · Terminé" : "") +
            (t.assignedMembership ? " · " + getUserDisplayName(t.assignedMembership.user) : ""),
          icon: symbol(t.label),
          tint: theme(t.employeeEvent.eventTemplate.label),
          state: t.status === "DONE" ? "isDone" : "",
          href: `/dashboard/employees/${e.id}?parcours=${t.employeeEvent.id}&etape=${t.id}`,
        };
      }),
    ...leaves
      .filter(
        (l) =>
          isHere(l.employeeId, d) &&
          !category &&
          view !== "todo" &&
          dateKey(l.startDate) <= d &&
          dateKey(l.endDate) >= d &&
          !(
            l.returnDate &&
            l.returnReasonCode !== "02" &&
            l.returnDate > l.startDate &&
            dateKey(l.returnDate) <= d
          ),
      )
      .map((l) => ({
        id: l.id,
        employee: l.employeeId,
        name: l.employee.firstName + " " + l.employee.lastName,
        first: l.employee.firstName,
        label: `${paletteFor(l.type).label} · ${dateText(dateKey(l.startDate))} – ${dateText(dateKey(l.endDate))} · ${l.status === "VALIDATED" ? "Validée" : "En attente"}`,
        icon: "sun" as const,
        tint: "pine leave-" + l.type,
        state: l.status === "VALIDATED" ? "" : "waiting",
        href: "/dashboard/absences?demande=" + l.id,
      })),
  ];
  const chosen = eventList(selected);
  const url = (day: string, mode = view, cat = category) =>
    `/dashboard/calendar?month=${day.slice(0, 7)}&day=${day}&view=${mode}${site ? "&site=" + encodeURIComponent(site) : ""}${cat ? "&category=" + encodeURIComponent(cat) : ""}`;
  const modes = [
    ["all", "Tout le planning"],
    ["mine", "Mes tâches"],
    ["todo", "À faire"],
    ...(admin ? [["off", "Absences"]] : []),
  ];
  const categories = [...new Set(tasks.map((t) => t.employeeEvent.eventTemplate.label))];
  return (
    <>
      <PageTop title="Calendrier" icon="calendar">
        {admin ? (
          <Link
            className="add"
            aria-label="Saisir une absence"
            href={"/dashboard/absences?vue=saisir&date=" + selected}
          >
            <Icon name="plus" />
            <span>Saisir une absence</span>
          </Link>
        ) : null}
      </PageTop>
      <div id="board">
        <div className="office month">
          <div className="officeTitle">
            <div className="row">
              <Link className="tool" aria-label="Mois précédent" href={url(addDays(raw + "-01", -1), view, "")}>
                <Icon name="left" />
              </Link>
              <h2>
                {MONTH_LABELS[month]} <em>{year}</em>
              </h2>
              <Link
                className="tool"
                aria-label="Mois suivant"
                href={url(addDays(raw + "-01", new Date(Date.UTC(year, month + 1, 0)).getUTCDate()), view, "")}
              >
                <Icon name="right" />
              </Link>
            </div>
            <div className="row">
              <Link className="textAction" href={url(today, view, "")}>
                Aujourd’hui
              </Link>
              {categories.length && view !== "off" ? (
                <form className="row">
                  <input type="hidden" name="month" value={raw} />
                  <input type="hidden" name="day" value={selected} />
                  <input type="hidden" name="view" value={view} />
                  {site ? <input type="hidden" name="site" value={site} /> : null}
                  <select aria-label="Parcours affichés" id="calFilters" name="category" defaultValue={category}>
                    <option value="">Tous les parcours</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <button aria-label="Filtrer" className="tool">
                    <Icon name="sliders" />
                  </button>
                </form>
              ) : null}
            </div>
          </div>
          <div className="row between rosterTabs">
            {admin ? <CalendarTabs active="month" day={selected} site={site} /> : <span />}
            <details className="monthModes">
              <summary>
                {modes.find(([key]) => key === view)?.[1]} <Icon name="down" />
              </summary>
              <div>
                {modes.map(([id, label]) => (
                  <Link
                    key={id}
                    href={url(selected, id, "")}
                    scroll={false}
                    aria-current={id === view ? "page" : undefined}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </details>
          </div>
          {locations ? <SiteFilter options={locations.options} value={site} href={url(selected)} /> : null}
          <div className="calendarBody">
            <div className="calList">
              <div className="dategrid">
                {WEEKDAY_LABELS.map((d) => (
                  <span className="dayName" key={d}>
                    {d}
                  </span>
                ))}
                {grid.map(({ inMonth, key }, i) => {
                  const entries = eventList(key);
                  return !inMonth ? (
                    <div className="otherMonth" key={key}>
                      {Number(key.slice(8))}
                    </div>
                  ) : (
                    <Link
                      scroll={false}
                      prefetch={false}
                      key={key}
                      href={url(key)}
                      className={"sheetDay" + (i % 7 >= 5 ? " closed" : "")}
                      aria-current={selected === key ? "date" : undefined}
                      aria-label={longDay(key) + ", " + entries.length + " événements"}
                    >
                      <span className={"dateNum" + (key === today ? " isNow" : "")}>{Number(key.slice(8))}</span>
                      <span className="calMarks">
                        {entries.slice(0, 2).map((e) => (
                          <span key={e.id} className={`ribbon ${e.tint} ${e.state}`} title={e.label}>
                            <Icon name={e.icon} />
                            <span>{e.first}</span>
                          </span>
                        ))}
                        {entries.length > 2 ? <small>+{entries.length - 2}</small> : null}
                      </span>
                    </Link>
                  );
                })}
              </div>
              <div className="legend">
                {leaves.some((l) => l.type === "PATERNITY") ? (
                  <span className="leave-PATERNITY">
                    <i />
                    Congé paternité
                  </span>
                ) : null}
                {["Embauche", "Contrat", "Absence", "Visite médicale", "Autre"].map((label) => (
                  <span className={theme(label)} key={label}>
                    <i />
                    {label}
                  </span>
                ))}
                <span>
                  <i className="dashed" />
                  En attente
                </span>
              </div>
            </div>
            <section className="daySide">
              <h3>{longDay(selected)}</h3>
              {chosen.map((e) => (
                <Link className={"agendaLine " + e.tint} key={e.id} href={e.href}>
                  <Face id={e.employee} size={37} />
                  <span>
                    <b>{e.name}</b>
                    <small>{e.label}</small>
                  </span>
                  <Icon name="right" />
                </Link>
              ))}
              {!chosen.length ? <p className="quiet">Aucun événement pour cette sélection.</p> : null}
              <Link className="textAction" href={"/dashboard/events?jour=" + selected}>
                Voir la chronologie <Icon name="arrow" />
              </Link>
            </section>
          </div>
          {!site ? (
            <div className="studioFilters">
              <Link href="/dashboard?filter=overdue">En retard · {late}</Link>
              <Link href="/dashboard?filter=soon">Sous 7 jours</Link>
              {isAiEnabled() ? <MonthSummaryButton year={year} month={month} /> : null}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
