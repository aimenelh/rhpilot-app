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
  paletteFor,
  type PresenceLeave,
  type DayRange,
  type Milestone,
} from "@/lib/presence";
import type { Employee } from "../absences/AbsencesWorkspace";
import { CalendarTabs } from "./CalendarTabs";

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
  initialDay,
  onRange,
  onOpen,
  onFocus,
}: {
  employees: Employee[];
  coverage: PresenceLeave[];
  markers: Milestone[];
  initialDay?: string;
  onRange: (range: DayRange) => void;
  onOpen: (id: string) => void;
  onFocus: (d: string) => void;
}) {
  const router = useRouter();
  const today = dateKey(new Date()),
    target = initialDay || today;
  const [count, setCount] = useState(9),
    [all, showAll] = useState(!weekday(target)),
    [picked, select] = useState(target);
  const [first, begin] = useState(() => advance(target, -1, !weekday(target)));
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
    begin(advance(day, -1, withClosed));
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
  const days = useMemo(() => dateStrip(first, count, all), [first, count, all]);
  const last = days[count - 1],
    day = days.includes(picked) ? picked : days[0];
  function jump(delta: number) {
    const start = advance(first, delta * count, all);
    begin(start);
    choose(advance(start, Math.max(0, days.indexOf(day)), all));
  }
  const visible = useMemo(
    () =>
      coverage.filter((a) => a.start <= last && a.end >= first).sort((a, b) => Number(b.approved) - Number(a.approved)),
    [coverage, first, last],
  );
  const byPerson = useMemo(() => groupByPerson(visible), [visible]);
  const events = useMemo(() => groupByPerson(markers), [markers]);
  const rows = employees.filter((p) => {
    if (search && !norm(name(p) + " " + (p.position || "")).includes(norm(search.trim()))) return false;
    if (!only && !status && !type) return true;
    return byPerson
      .get(p.id)
      ?.some(
        (l) =>
          (!type || l.type === type) &&
          (!status || l.approved === (status === "yes")) &&
          days.some((d) => l.start <= d && d <= l.end && employed(p, d)),
      );
  });
  function details(d: string) {
    const people = employees.filter((p) => employed(p, d));
    const off = people.filter((p) => byPerson.get(p.id)?.some((l) => l.approved && l.start <= d && d <= l.end));
    const ids = new Set(off.map((p) => p.id));
    return { total: people.length, off, active: people.filter((p) => !ids.has(p.id)) };
  }
  const summary = details(day);
  const waiting = visible.filter((q) => !q.approved && q.start <= day && q.end >= day);
  const kinds = [...new Set(["PAID_LEAVE", "PATERNITY", ...visible.map((q) => q.type)])];
  const month = dateText(day, { month: "long" });
  function read(x: number, y: number) {
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]")?.dataset;
    if (!drag.current || !cell?.slot || cell.person !== drag.current.person.id) return null;
    const { person, day: start } = drag.current;
    return canSelect(person, byPerson.get(person.id) ?? [], start, cell.slot);
  }
  function renderRow(p: Employee) {
    const leaves = byPerson.get(p.id) ?? [],
      milestones = events.get(p.id) ?? [];
    const slots = days.map((d) => (employed(p, d) ? leaves.find((a) => a.start <= d && a.end >= d) : undefined));
    return (
      <div key={p.id} className="rosterRow">
        <button className="rosterName" onClick={() => router.push("/dashboard/employees/" + p.id)} title={name(p)}>
          <Face id={p.id} size={38} />
          <span>
            <b>{name(p)}</b>
            <small>{p.position}</small>
          </span>
        </button>
        {days.map((d, i) => {
          const q = slots[i],
            event = milestones.find((m) => m.day === d);
          const label = name(p) + " · " + longDay(d) + " · ";
          const base = "rosterCell " + (d === day ? "lookAt " : "");
          if (!employed(p, d))
            return <button key={d} disabled aria-label={label + "Hors contrat"} className={base + "prehire"} />;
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
          const active = range?.employeeId === p.id && range.start <= d && range.end >= d;
          return (
            <button
              key={d}
              data-person={p.id}
              data-slot={d}
              className={base + "freeSlot" + (active ? " inking" : "")}
              aria-label={label + "Saisir une absence"}
              title={label + "Saisir une absence"}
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
                <i />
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
        <CalendarTabs day={day} active="attendance" />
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
              onChange={() => center(all && !weekday(day) ? advance(day, 1, false) : day, !all)}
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
              if (d && e.target.validity.valid) center(d, all || !weekday(d));
            }}
          />
        </div>
      ) : null}
      <div className="rosterSheet" style={{ "--ndays": count } as CSSProperties}>
        <div className="rosterRow dayLabels">
          <button onClick={() => center(today, all || !weekday(today))}>Aujourd’hui</button>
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
          <b title="Effectif prévu dans toute l’équipe">{rows.length === employees.length ? "Présents" : "Équipe"}</b>
          {days.map((d) => {
            const { total, active } = details(d);
            return (
              <button
                key={d}
                aria-label={longDay(d) + " · " + active.length + " présents prévus sur " + total}
                className={d === day ? "lookAt" : ""}
                onClick={() => choose(d)}
              >
                <b>{active.length}</b>
                <small>/ {total}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="legend">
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
            {summary.off.length ? "Absences validées · " + summary.off.map(name).join(", ") : "Aucune absence validée"}
          </p>
          {waiting.map((q) => (
            <button className="textAction openWaiting" key={q.id} onClick={() => onOpen(q.id)}>
              Demande de {employees.find((p) => p.id === q.employeeId)?.firstName}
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
            {summary.active.length} / {summary.total}
          </b>
        </div>
      </div>
      <Link className="textAction" href="/dashboard/absences">
        Voir les demandes <Icon name="arrow" />
      </Link>
    </div>
  );
}
