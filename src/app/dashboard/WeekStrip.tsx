"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dateKey, asDay, addDays, shortDate } from "@/lib/pilotPlanning";
import type { DashboardTask } from "./dashboardModel";

const heights = [31, 22, 42, 29, 39, 23, 32];
export function weekday(day: string) {
  return (asDay(day).getUTCDay() + 6) % 7;
}
export function WeekStrip({
  today,
  task,
  items,
  picked,
  onSelect,
  drop,
  owner,
  onOwner,
  owners,
}: {
  today: string;
  task?: DashboardTask;
  items: DashboardTask[];
  picked: string | null;
  onSelect: (day: string | null) => void;
  drop: (task: DashboardTask, day: string) => void;
  owner: string;
  onOwner: (owner: string) => void;
  owners: string[];
}) {
  const [over, setOver] = useState("");
  const current = picked || today;
  const monday = addDays(current, -weekday(current));
  const week = heights.map((_, i) => addDays(monday, i));
  const grouped = new Map<string, DashboardTask[]>();
  for (const action of items) {
    const key = dateKey(new Date(action.dueDate));
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(action);
  }
  const y = heights.map((v, i) => (week[i] === picked ? v - 6 : v));
  const d = y.map((v, i) => "C" + [i * 100 + 10, y[i - 1] ?? v, i * 100 + 20, v, i * 100 + 50, v].join(" ")).join(" ");
  return (
    <section className="rhp-week" aria-label="Semaine de travail">
      <div className="rhp-week-tools">
        <button aria-label="Semaine précédente" onClick={() => onSelect(addDays(current, -7))}>
          <ChevronLeft size={17} />
        </button>
        <strong>
          {shortDate(monday)} – {shortDate(week[6])} {week[6].slice(0, 4)}
        </strong>
        <button aria-label="Semaine suivante" onClick={() => onSelect(addDays(current, 7))}>
          <ChevronRight size={17} />
        </button>
        {picked && <button onClick={() => onSelect(null)}>Toutes les dates</button>}
        {owners.length > 0 && (
          <select aria-label="Responsable des actions" value={owner} onChange={(e) => onOwner(e.target.value)}>
            <option value="">Toute l’équipe</option>
            {owners.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="rhp-week-days">
        <svg viewBox="0 0 700 64" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path
            pathLength="1"
            vectorEffect="non-scaling-stroke"
            stroke="#e74830"
            strokeWidth="2.1"
            d={`M-5 38 ${d} C694 ${y[6]} 693 16 681 18 C666 21 681 49 706 33`}
          />
        </svg>
        {week.map((day, i) => {
          const list = grouped.get(day) ?? [];
          const names = Array.from(new Map(list.map((t) => [t.employeeId, t.employeeName])).values());
          return (
            <button
              key={day}
              aria-label={`${shortDate(day)}, ${list.length} étape${list.length === 1 ? "" : "s"}`}
              data-now={day === today}
              aria-pressed={picked === day}
              data-over={!!task && over === day}
              title={list.map((t) => t.employeeName + " · " + t.label).join("\n")}
              onClick={() => onSelect(day === picked ? null : day)}
              onDragOver={(e) => {
                if (task) {
                  e.preventDefault();
                  setOver(day);
                }
              }}
              onDragLeave={() => setOver("")}
              onDrop={(e) => {
                if (!task) return;
                e.preventDefault();
                setOver("");
                drop(task, day);
              }}
            >
              <span>
                {asDay(day).toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" }).slice(0, 3)}{" "}
                <b>{Number(day.slice(-2))}</b>
              </span>
              {names.length ? (
                <span className="rhp-initials" aria-hidden="true" style={{ top: y[i] + 30 }}>
                  {names.slice(0, 3).map((name, index) => (
                    <span key={index}>
                      {name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((n) => n.charAt(0))
                        .join("")
                        .toUpperCase()}
                    </span>
                  ))}
                </span>
              ) : (
                <i style={{ top: y[i] + 30 }} />
              )}
              <small>
                {list.length}
                <span> étape{list.length !== 1 ? "s" : ""}</span>
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
