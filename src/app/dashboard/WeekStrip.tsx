"use client";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Face, Icon, longDay, dateText, weekName } from "@/components/atelier/Studio";
import { addDays, asDay, dateKey } from "@/lib/pilotPlanning";
import type { DashboardTask } from "./dashboardModel";
export type Choice = { id: string; name: string };
export function monday(day: string) {
  return addDays(day, -((asDay(day).getUTCDay() + 6) % 7));
}
const dateNumber = (day: string) => Number(day.slice(8));
export function WeekOff({ from, to }: { from: string; to: string }) {
  const start = monday(from),
    end = addDays(monday(to), 6);
  const weeks = (+asDay(end) - +asDay(start) + 86400000) / 604800000;
  return (
    <div className="weekOff wait">
      {Array.from({ length: Math.min(weeks, 4) * 7 }, (_, i) => {
        const d = addDays(start, i);
        return (
          <span key={d} className={d >= from && d <= to ? "off" : ""} title={longDay(d)}>
            <small>{weekName(d)[0]}</small>
            <b>{dateNumber(d)}</b>
          </span>
        );
      })}
    </div>
  );
}
function Wave({ heights: h }: { heights: number[] }) {
  const w = 200 * h.length;
  let path = "M-10 45";
  h.forEach((v, i) => {
    path +=
      i === 0 ? ` C35 45 45 ${v} 100 ${v}` : ` C${i * 200 - 17} ${h[i - 1]} ${i * 200 + 17} ${v} ${i * 200 + 100} ${v}`;
  });
  path += ` C${w - 26} ${h[h.length - 1]} ${w - 33} 23 ${w - 50} 22 C${w - 67} 21 ${w - 55} 57 ${w + 8} 41`;
  return (
    <svg
      className="weekLine"
      viewBox={`0 0 ${w} 80`}
      preserveAspectRatio="none"
      fill="none"
      stroke="#d83c23"
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path vectorEffect="non-scaling-stroke" pathLength="1" d={path} />
    </svg>
  );
}
export function WeekStrip({
  day,
  today,
  choose,
  owner,
  setOwner,
  owners,
  tasks,
  drop,
  dragging,
}: {
  day: string;
  today: string;
  choose: (day: string) => void;
  owner: string;
  setOwner: (id: string) => void;
  owners: Choice[];
  tasks: DashboardTask[];
  drop: (day: string) => void;
  dragging: boolean;
}) {
  const start = monday(day),
    sat = addDays(start, 5),
    sun = addDays(start, 6);
  const [full, toggle] = useState(false);
  const seven =
    full ||
    day >= sat ||
    tasks.some((t) => {
      const d = t.day || dateKey(new Date(t.dueDate));
      return d === sat || d === sun;
    });
  const days = Array.from({ length: seven ? 7 : 5 }, (_, i) => addDays(start, i)),
    end = days[days.length - 1];
  const heights = days.map((d, i) => [42, 30, 49, 33, 45, 29, 39][i] - (day === d ? 4 : 0));
  const chosen = owner ? owners.filter((o) => o.id === owner) : owners.slice(0, 3);
  return (
    <section className="weekPicker" aria-label="Semaine de travail">
      <div className="weekTools row between">
        <div className="row">
          <button className="tool" aria-label="Semaine précédente" onClick={() => choose(addDays(day, -7))}>
            <Icon name="left" />
          </button>
          <b>
            {start.slice(0, 7) === end.slice(0, 7)
              ? dateNumber(start)
              : dateText(start, { month: "short", day: "numeric" })}{" "}
            – {dateText(end)}
            {end.slice(0, 4) !== today.slice(0, 4) ? " " + end.slice(0, 4) : ""}
          </b>
          <button className="tool" aria-label="Semaine suivante" onClick={() => choose(addDays(day, 7))}>
            <Icon name="right" />
          </button>
          {day !== today ? (
            <button className="backToday" onClick={() => choose(today)}>
              Aujourd’hui
            </button>
          ) : null}
          <button
            className="studioWeekend"
            onClick={() => {
              toggle(!seven);
              if (day >= sat) choose(addDays(start, 4));
            }}
            aria-pressed={seven}
            hidden={seven && tasks.some((t) => [sat, sun].includes(t.day || dateKey(new Date(t.dueDate))))}
          >
            {seven ? "5 j" : "7 j"}
          </button>
        </div>
        <label className="teamSelect">
          <span className="overlap">
            {chosen.map((o) => (
              <Face key={o.id} id={o.id} size={26} />
            ))}
          </span>
          <span className="shortTeam" aria-hidden="true">
            {owner ? chosen[0]?.name.split(" ")[0] || "À assigner" : "Équipe"}
            <Icon name="down" />
          </span>
          <select
            id="teamSelect"
            aria-label="Filtrer par responsable"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">Toute l’équipe</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value="unassigned">À assigner</option>
          </select>
        </label>
      </div>
      <div className={"weekDays" + (seven ? " fullWeek" : "")}>
        <Wave heights={heights} />
        {days.map((d, i) => {
          const list = tasks.filter((t) => (t.day || dateKey(new Date(t.dueDate))) === d),
            people = [...new Set(list.map((t) => t.employeeId))],
            pending = list.filter((t) => !t.done);
          return (
            <button
              key={d}
              className="pickDay"
              style={{ "--lift": heights[i] + "px" } as CSSProperties}
              aria-pressed={day === d}
              aria-current={d === today ? "date" : undefined}
              aria-label={`${longDay(d)}, ${pending.length} à faire`}
              title={list.map((t) => t.employeeName + " · " + t.label).join("\n") || "Aucune échéance"}
              onClick={() => choose(d)}
              onDragOver={(e) => {
                if (dragging) {
                  e.preventDefault();
                  e.currentTarget.classList.add("dropHere");
                }
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("dropHere")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("dropHere");
                if (dragging) drop(d);
              }}
            >
              <span className="dayStamp">
                <span>{weekName(d)}</span> <b>{dateNumber(d)}</b>
              </span>
              <span className={"faceGroup" + (!people.length ? " restDay" : "")}>
                {people.slice(0, 3).map((id) => {
                  const done = !pending.some((t) => t.employeeId === id);
                  return (
                    <span className={done ? "face taskDone" : "face"} key={id}>
                      <Face id={id} size={44} />
                      {done ? (
                        <i>
                          <Icon name="check" />
                        </i>
                      ) : null}
                    </span>
                  );
                })}
                {people.length > 3 ? <span className="overflowCount">+{people.length - 3}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
