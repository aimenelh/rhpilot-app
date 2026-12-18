"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Face, Icon, longDay, dateText, theme, symbol, weekName } from "@/components/atelier/Studio";
import { employed } from "@/lib/absenceCoverage";
import { dateKey } from "@/lib/pilotPlanning";
import {
  advance,
  canSelect,
  dateStrip,
  groupByPerson,
  weekday,
  holiday,
  paletteFor,
  type PresenceLeave,
  type DayRange,
  type Milestone,
} from "@/lib/presence";
import type { Employee } from "../absences/AbsencesWorkspace";
import { dailyPlan, forecastLabel, inTeam, managerOptions } from "@/lib/teamSchedule";
import type { HolidayOptions } from "@/lib/payroll/bulletin/calendar";
import { atSite, filterSite, locationOn, siteLabel, type LocationMap, type LocationOption } from "@/lib/workSites";
import { SiteFilter } from "@/components/atelier/SiteFilter";
import { CalendarTabs } from "./CalendarTabs";
import "./teamForecast.css";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const name = (p: Employee) => p.firstName + " " + p.lastName;
const num = (d: string) => Number(d.slice(8));
const mini = (d: string) => dateText(d, { day: "numeric", month: "short" });
const shortTitle = (s: string) =>
  /essai/i.test(s) ? "Essai" : /visite/i.test(s) ? "Visite" : /embauche/i.test(s) ? "Arrivée" : s;
export function Attendance({
  employees,
  coverage,
  markers,
  holidays,
  initialDay,
  locations,
  initialSite,
  onRange,
  onOpen,
  onFocus,
}: {
  employees: Employee[];
  holidays?: HolidayOptions;
  coverage: PresenceLeave[];
  markers: Milestone[];
  initialDay?: string;
  locations?: { history: LocationMap; options: LocationOption[] };
  initialSite?: string;
  onRange: (range: DayRange) => void;
  onOpen: (id: string) => void;
  onFocus: (d: string) => void;
}) {
  const router = useRouter();
  const today = dateKey(new Date()),
    target = initialDay || today;
  const [count, setCount] = useState(9),
    [all, showAll] = useState(!weekday(target, holidays)),
    [picked, select] = useState(target);
  const [first, begin] = useState(() => advance(target, -1, all, holidays));
  const [only, showOnly] = useState(false),
    [search, find] = useState(""),
    [filters, filter] = useState(false);
  const [type, kind] = useState(""),
    [status, setStatus] = useState("");
  const touch = useRef(false);
  const drag = useRef<{ person: Employee; day: string; pointer: number } | null>(null);
  const [range, paint] = useState<DayRange | null>(null);
  const [invalid, warn] = useState(false);
  function clear() {
    drag.current = null;
    paint(null);
    warn(false);
  }
  function choose(day: string) {
    select(day);
    onFocus(day);
  }
  function center(day: string, withClosed = all) {
    showAll(withClosed);
    begin(advance(day, -1, withClosed, holidays));
    choose(day);
  }
  useEffect(() => {
    function resize() {
      setCount(window.innerWidth <= 740 ? 5 : window.innerWidth <= 1060 ? 7 : 9);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") clear();
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", clear);
    };
  }, []);
  const days = useMemo(() => dateStrip(first, count, all, holidays), [first, count, all, holidays]);
  const last = days[count - 1],
    day = days.includes(picked) ? picked : days[0];
  function jump(delta: number) {
    const start = advance(first, delta * count, all, holidays);
    begin(start);
    choose(advance(start, Math.max(0, days.indexOf(day)), all, holidays));
  }
  const visible = useMemo(
    () =>
      coverage
        .filter((a) => a.start <= last && a.end >= first)
        .sort((a, b) => Number(b.approved) - Number(a.approved)),
    [coverage, first, last],
  );
  const byPerson = useMemo(() => groupByPerson(visible), [visible]);
  const events = useMemo(() => groupByPerson(markers), [markers]);
  const [location, pickSite] = useState(() => filterSite(initialSite, locations?.options ?? []));
  const matches = (p: Employee, d: string) => atSite(locations?.history[p.id], d, location);
  const [manager, selectManager] = useState("");
  const managers = useMemo(() => managerOptions(employees), [employees]);
  const team = useMemo(() => employees.filter((p) => inTeam(p, manager)), [employees, manager]);
  const plans = useMemo(
    () =>
      new Map(
        days.map((d) => [
          d,
          dailyPlan(
            team.filter((p) => atSite(locations?.history[p.id], d, location)),
            byPerson,
            d,
            holiday(d, holidays),
          ),
        ]),
      ),
    [team, byPerson, days, holidays, locations, location],
  );
  const visibleTeam = team.filter((p) => !location || days.some((d) => matches(p, d)));
  const rows = visibleTeam.filter((p) => {
    if (search && !norm(name(p) + " " + (p.position || "")).includes(norm(search.trim()))) return false;
    if (!only && !status && !type) return true;
    return byPerson
      .get(p.id)
      ?.some(
        (l) =>
          (!type || l.type === type) &&
          (!status || l.approved === (status === "yes")) &&
          days.some((d) => l.start <= d && d <= l.end && employed(p, d) && matches(p, d)),
      );
  });
  const summary = plans.get(day)!;
  const waiting = team
    .filter((p) => employed(p, day) && matches(p, day))
    .flatMap((p) =>
      (byPerson.get(p.id) ?? [])
        .filter((q) => !q.approved && q.start <= day && q.end >= day)
        .map((q) => ({ q, p })),
    );
  const kinds = [...new Set(["PAID_LEAVE", "PATERNITY", ...visible.map((q) => q.type)])];
  const month = dateText(day, { month: "long" });
  function read(x: number, y: number) {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]")?.dataset;
    if (!drag.current || !cell?.slot || cell.person !== drag.current.person.id) return null;
    const { person, day: start } = drag.current;
    const [from, to] = [start, cell.slot].sort();
    if (
      location &&
      locations?.history[person.id]?.some((m) => m.from > from && m.from <= to && !matches(person, m.from))
    )
      return null;
    return canSelect(person, byPerson.get(person.id) ?? [], start, cell.slot);
  }
  function renderRow(p: Employee) {
    const leaves = byPerson.get(p.id) ?? [],
      milestones = events.get(p.id) ?? [];
    const slots = days.map((d) =>
      employed(p, d) && matches(p, d) ? leaves.find((a) => a.start <= d && a.end >= d) : undefined,
    );
    return (
      <div key={p.id} className="rosterRow">
        <button className="rosterName" onClick={() => router.push("/dashboard/employees/" + p.id)} title={name(p)}>
          <Face id={p.id} size={38} />
          <span>
            <b>{name(p)}</b>
            <small>
              {!location && locations?.options.length
                ? siteLabel(locations.options, locationOn(locations.history[p.id], day))
                : p.position}
            </small>
          </span>
        </button>
        {days.map((d, i) => {
          const q = slots[i],
            event = milestones.find((m) => m.day === d);
          const label = name(p) + " · " + longDay(d) + " · ";
          const base = "rosterCell " + (d === day ? "lookAt " : "");
          if (!employed(p, d))
            return <button key={d} disabled aria-label={label + "Hors contrat"} className={base + "prehire"} />;
          if (!matches(p, d))
            return (
              <button
                key={d}
                disabled
                aria-label={label + "Hors du site"}
                title="Hors du site"
                className={base + "otherLocation"}
              />
            );
          if (q) {
            const palette = paletteFor(q.type),
              title = label + palette.label + (q.approved ? " · Validée" : " · En attente");
            const start = slots[i - 1]?.id !== q.id,
              end = slots[i + 1]?.id !== q.id;
            return (
              <button
                key={d}
                className={
                  base +
                  "offSlot " +
                  (q.approved ? "yes" : "wait") +
                  (start ? " startSlot" : "") +
                  (end ? " endSlot" : "")
                }
                style={{ "--off": palette.color, "--tintOff": palette.wash } as CSSProperties}
                onClick={() => onOpen(q.id)}
                title={title}
                aria-label={title}
              >
                <span>
                  {start ? (
                    <>
                      {!q.approved ? <Icon name="clock" /> : q.type === "PAID_LEAVE" ? <Icon name="sun" /> : null}
                      <b>{palette.code}</b>
                    </>
                  ) : (
                    <i />
                  )}
                </span>
              </button>
            );
          }
          if (event)
            return (
              <button
                key={d}
                className={base + "eventSlot " + theme(event.label)}
                title={label + event.label}
                aria-label={label + event.label}
                onClick={() => router.push("/dashboard/employees/" + p.id + "?parcours=" + event.id)}
              >
                <span>
                  <Icon name={symbol(event.label)} />
                  <small>{shortTitle(event.label)}</small>
                </span>
              </button>
            );
          const note = plans.get(d)?.statuses.get(p.id);
          const hint = label + (note ?? "Présence prévue") + " · Saisir une absence";
          const active = range?.employeeId === p.id && range.start <= d && range.end >= d;
          return (
            <button
              key={d}
              data-person={p.id}
              data-slot={d}
              className={
                base +
                "freeSlot" +
                (note === "Horaire à confirmer" ? " needsPlan" : note ? " restDay" : "") +
                (active ? " inking" : "")
              }
              aria-label={hint}
              title={hint}
              onPointerDown={(e) => {
                touch.current = e.pointerType === "touch";
                if (e.button !== 0 || !e.isPrimary || touch.current) return;
                drag.current = { day: d, person: p, pointer: e.pointerId };
                e.currentTarget.setPointerCapture(e.pointerId);
                paint({ start: d, end: d, employeeId: p.id });
              }}
              onPointerMove={(e) => {
                if (drag.current?.pointer !== e.pointerId) return;
                const next = read(e.clientX, e.clientY);
                paint(next);
                warn(!next);
              }}
              onPointerCancel={clear}
              onLostPointerCapture={clear}
              onPointerUp={(e) => {
                if (drag.current?.pointer !== e.pointerId) return;
                const result = read(e.clientX, e.clientY);
                clear();
                if (result) onRange(result);
              }}
              onClick={(e) => {
                if (e.detail === 0 || touch.current) onRange({ employeeId: p.id, start: d, end: d });
                touch.current = false;
              }}
            >
              <span>
                <i>{note === "Horaire à confirmer" ? "?" : null}</i>
                <Icon name="plus" />
              </span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="office month attendance">
      <div className="officeTitle">
        <h2>
          {month[0].toUpperCase() + month.slice(1)} <em>{day.slice(0, 4)}</em>
        </h2>
        <div className="row pager">
          <button className="tool" aria-label="Jours précédents" onClick={() => jump(-1)}>
            <Icon name="left" />
          </button>
          <b>
            {first.slice(0, 7) === last.slice(0, 7) ? num(first) : mini(first)} – {mini(last)}
          </b>
          <button className="tool" aria-label="Jours suivants" onClick={() => jump(1)}>
            <Icon name="right" />
          </button>
        </div>
      </div>
      <div className="row between rosterTabs">
        <CalendarTabs day={day} active="attendance" site={location} />
        <button
          className="tool"
          aria-label="Filtrer les présences"
          aria-expanded={filters}
          onClick={() => filter(!filters)}
        >
          <Icon name="sliders" />
          {only || all || status || search || type ? <i /> : null}
        </button>
      </div>
      {filters ? (
        <div className="rosterControls">
          <input
            placeholder="Nom ou poste"
            aria-label="Nom ou poste"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select aria-label="Motif de l’absence" value={type} onChange={(e) => kind(e.target.value)}>
            <option value="">Tous les motifs</option>
            {[...new Set([...kinds, type])].filter(Boolean).map((k) => (
              <option key={k} value={k}>
                {paletteFor(k).label}
              </option>
            ))}
          </select>
          <select aria-label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous les états</option>
            <option value="yes">Validées</option>
            <option value="wait">En attente</option>
          </select>
          <label>
            <input type="checkbox" checked={only} onChange={() => showOnly(!only)} /> Avec absence
          </label>
          <label>
            <input
              type="checkbox"
              checked={all}
              onChange={() => center(all && !weekday(day, holidays) ? advance(day, 1, false, holidays) : day, !all)}
            />{" "}
            Week-ends et jours fériés
          </label>
          <input
            type="date"
            aria-label="Aller au jour"
            value={day}
            min="1900-01-01"
            max="2199-12-31"
            onChange={(e) => {
              const d = e.target.value;
              if (d && e.target.validity.valid) center(d, all || !weekday(d, holidays));
            }}
          />
        </div>
      ) : null}
      <div className="teamForecast">
        {locations ? (
          <SiteFilter
            options={locations.options}
            value={location}
            onChange={(s) => {
              pickSite(s);
              clear();
            }}
          />
        ) : null}
        {managers.some(([id]) => id !== "none") ? (
          <label>
            Équipe
            <select
              aria-label="Filtrer par responsable"
              value={manager}
              onChange={(e) => {
                selectManager(e.target.value);
                clear();
              }}
            >
              <option value="">Tous les responsables</option>
              {managers.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div aria-live="polite">
          <b>
            {mini(day)} · {forecastLabel(summary)}
          </b>
          {summary.pending.length > 0 ? (
            <span>
              Si toutes les demandes sont acceptées, l’effectif prévu passe à {summary.after} sur {summary.total}.
            </span>
          ) : null}
          {summary.unknown.length > 0 ? (
            <span>
              {summary.unknown.length} horaire{summary.unknown.length > 1 ? "s" : ""} à confirmer (hors décompte).
            </span>
          ) : null}
          {rows.length !== visibleTeam.length ? (
            <span>Le calcul porte sur toute l’équipe sélectionnée.</span>
          ) : null}
        </div>
      </div>
      <div className="rosterSheet" style={{ "--ndays": count } as CSSProperties}>
        <div className="rosterRow dayLabels">
          <button onClick={() => center(today, all || !weekday(today, holidays))}>Aujourd’hui</button>
          {days.map((d) => (
            <button key={d} aria-label={longDay(d)} onClick={() => choose(d)} aria-pressed={d === day}>
              {weekName(d).slice(0, 3)} <b>{num(d)}</b>
            </button>
          ))}
        </div>
        {rows.map(renderRow)}
        {!rows.length ? (
          <p className="quiet">
            {employees.length ? (
              "Aucun salarié ne correspond à ces filtres."
            ) : (
              <Link className="textAction" href="/dashboard/employees/new">
                Ajouter un premier salarié <Icon name="arrow" />
              </Link>
            )}
          </p>
        ) : null}
        <div className="rosterRow totals">
          <b title="Présences prévues sur les horaires connus de l’équipe">Prévus</b>
          {days.map((d) => {
            const plan = plans.get(d)!;
            return (
              <button
                key={d}
                aria-label={
                  longDay(d) + " · " + forecastLabel(plan) + (plan.unknown.length ? " · Horaires à confirmer" : "")
                }
                className={d === day ? "lookAt" : ""}
                onClick={() => choose(d)}
              >
                <b>{plan.total ? plan.active.length : plan.unknown.length ? "?" : "–"}</b>
                {plan.total ? (
                  <small>
                    / {plan.total}
                    {plan.unknown.length ? "*" : ""}
                  </small>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="legend">
        {location ? (
          <span>
            <i style={{ background: "#d6e0e5" }} /> Hors du site
          </span>
        ) : null}
        <span>
          <i className="restKey" /> Non travaillé
        </span>
        {Array.from(plans.values()).some((p) => p.unknown.length > 0) ? (
          <span>? ou * · Horaires à confirmer</span>
        ) : null}
        {kinds.map((k) => (
          <span key={k}>
            <i style={{ background: paletteFor(k).color }} />
            {paletteFor(k).label}
          </span>
        ))}
        <span>
          <i className="dashed" />
          En attente
        </span>
        <span>
          <i className="unfilled" />
          Hors contrat
        </span>
        <span>
          <Icon name="flag" />
          Étape RH
        </span>
      </div>
      <div className="staffHint">
        <span>
          <Icon name="info" />{" "}
          {count === 5
            ? "Touchez une case libre pour saisir une absence."
            : "Cliquez ou glissez sur les jours libres d’une personne pour saisir une absence."}
        </span>
        <span id="selectionRead" aria-live="polite">
          {range
            ? mini(range.start) + " – " + mini(range.end)
            : invalid
              ? "Sélectionnez des dates libres sur la même ligne."
              : ""}
        </span>
      </div>
      <div className="summaryStaff">
        <div>
          <h3>{longDay(day)}</h3>
          <p>
            {summary.off.length
              ? "Absences validées · " + summary.off.map(name).join(", ")
              : "Aucune absence validée"}
          </p>
          {summary.unknown.length > 0 ? (
            <details className="teamMissing">
              <summary>Vérifier les horaires ({summary.unknown.length})</summary>
              {summary.unknown.map((p) => (
                <Link key={p.id} href={"/dashboard/employees/" + p.id}>
                  {name(p)} <Icon name="arrow" />
                </Link>
              ))}
            </details>
          ) : null}
          {waiting.map(({ q, p }) => (
            <button className="textAction openWaiting" key={q.id} onClick={() => onOpen(q.id)}>
              Demande de {name(p)}
              <Icon name="arrow" />
            </button>
          ))}
        </div>
        <div className="row">
          <span>
            {summary.active.slice(0, 6).map((p) => (
              <Face key={p.id} id={p.id} size={37} />
            ))}
          </span>
          <b>
            {summary.total ? summary.active.length + " / " + summary.total : summary.unknown.length ? "?" : "–"}
          </b>
        </div>
      </div>
      <Link className="textAction" href="/dashboard/absences">
        Voir les demandes <Icon name="arrow" />
      </Link>
    </div>
  );
}
