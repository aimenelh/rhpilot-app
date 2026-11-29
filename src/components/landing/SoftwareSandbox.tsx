"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Logomark } from "@/components/Brand";
import { KINDS, dayMonth, longDate, shortDate, type Kind, type Role } from "./liveMonthData";
import s from "./SoftwareSandbox.module.css";

// Le logiciel sans compte : le visiteur choisit un événement, un salarié et une
// date ; le parcours daté s'ajoute à la liste, à l'équipe et au calendrier, comme
// dans l'application. Les dates partent du jour de la visite (transmis par le
// serveur, pour que la page et l'hydratation s'accordent). Les réponses du
// Copilote sont calculées ici, à partir des données affichées.

type Person = { id: string; kind: Kind; name: string; first: string; time: number; role: string; user?: boolean };
type Task = { id: string; person: Person; label: string; role: Role; proof?: string; day: number };

const TODAY = 0;
const DAY_MS = 86_400_000;
const KIND_ORDER: Kind[] = ["embauche", "fin_periode_essai", "visite_medicale"];
const QUESTIONS = ["Que dois-je anticiper cette semaine ?", "Qu’est-ce qui est en retard ?", "Qui arrive bientôt ?"] as const;
const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function makeClock(todayIso: string) {
  const d = new Date(todayIso);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return {
    start,
    dayOf: (time: number) => Math.round((time - start) / DAY_MS),
    timeOf: (day: number) => start + day * DAY_MS,
  };
}
type Clock = ReturnType<typeof makeClock>;

function tasksOf(person: Person, clock: Clock): Task[] {
  return KINDS[person.kind].tasks.map((t, i) => ({ id: `${person.id}-${i}`, person, label: t.label(person.first), role: t.role, proof: t.proof, day: clock.dayOf(person.time) + t.offset }));
}

const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

// « Déclarer la DPAE » devient « déclarer la DPAE » : on garde les sigles.
const lowerFirst = (text: string) => (/^[A-ZÀ-Ý]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

const when = (day: number) => {
  const delta = day - TODAY;
  if (delta < 0) return `en retard de ${-delta} j`;
  if (delta === 0) return "aujourd’hui";
  if (delta === 1) return "demain";
  return `dans ${delta} j`;
};

export function SoftwareSandbox({ today }: { today: string }) {
  const clock = useMemo(() => makeClock(today), [today]);
  const { dayOf, timeOf } = clock;
  const [people, setPeople] = useState<Person[]>(() => [
    { id: "lea", kind: "embauche", name: "Léa Martin", first: "Léa", time: clock.timeOf(10), role: "Assistante commerciale" },
    { id: "karim", kind: "fin_periode_essai", name: "Karim Benali", first: "Karim", time: clock.timeOf(24), role: "Technicien" },
    { id: "tom", kind: "visite_medicale", name: "Tom Girard", first: "Tom", time: clock.timeOf(32), role: "Magasinier" },
  ]);
  const [selected, setSelected] = useState("lea");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<Kind>("embauche");
  const [fullName, setFullName] = useState("Sofia Lambert");
  const [date, setDate] = useState(() => isoDay(clock.timeOf(14)));
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [question, setQuestion] = useState<(typeof QUESTIONS)[number] | null>(null);
  const uid = useId();

  const tasks = useMemo(() => people.flatMap((p) => tasksOf(p, clock)), [people, clock]);
  // Les tâches passées de l'équipe de démonstration sont faites ; celles des
  // personnes ajoutées par le visiteur restent à faire, donc en retard si datées avant aujourd'hui.
  const isDone = (task: Task) => done.has(task.id) || (!task.person.user && task.day < TODAY);
  const person = people.find((p) => p.id === selected) ?? people[0];
  const plan = tasks.filter((t) => t.person.id === person.id);
  const planDone = plan.filter(isDone).length;
  const open = tasks.filter((t) => !isDone(t));
  const late = open.filter((t) => t.day < TODAY).sort((a, b) => a.day - b.day);
  const week = open.filter((t) => t.day >= TODAY && t.day < TODAY + 7).sort((a, b) => a.day - b.day);

  const minDate = isoDay(timeOf(-30));
  const maxDate = isoDay(timeOf(90));
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const name = fullName.trim().replace(/\s+/g, " ").slice(0, 60);
    const time = Date.parse(`${date}T00:00:00Z`);
    if (!name) {
      setFeedback({ ok: false, text: "Indiquez le prénom et le nom du salarié." });
      return;
    }
    if (Number.isNaN(time) || date < minDate || date > maxDate) {
      setFeedback({ ok: false, text: "Choisissez une date dans les trois prochains mois." });
      return;
    }
    const first = name.split(" ")[0];
    const added: Person = { id: `u${Date.now()}`, kind, name, first, time, role: "Nouveau dossier", user: true };
    const plan = tasksOf(added, clock);
    const lateCount = plan.filter((t) => t.day < TODAY).length;
    setPeople((list) => [...list.filter((p) => !p.user).concat(list.filter((p) => p.user).slice(-2)), added]);
    setSelected(added.id);
    const target = new Date(time);
    const base = new Date(clock.start);
    setMonthOffset((target.getUTCFullYear() - base.getUTCFullYear()) * 12 + target.getUTCMonth() - base.getUTCMonth());
    setOpenDay(null);
    setFeedback({ ok: true, text: `${KINDS[kind].label} de ${first} le ${dayMonth(time)} : ${plan.length} étapes datées${lateCount ? `, dont ${lateCount} déjà en retard` : ""}.` });
  };

  const toggle = (task: Task) =>
    setDone((set) => {
      const next = new Set(set);
      if (next.has(task.id)) next.delete(task.id);
      else next.add(task.id);
      return next;
    });

  // Calendrier du mois affiché, semaines commençant le lundi.
  const origin = new Date(clock.start);
  const first = Date.UTC(origin.getUTCFullYear(), origin.getUTCMonth() + monthOffset, 1);
  const month = new Date(first).getUTCMonth();
  const year = new Date(first).getUTCFullYear();
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => (i < lead || i >= lead + daysInMonth ? null : dayOf(first) + i - lead));
  const byDay = new Map<number, Task[]>();
  for (const t of tasks) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]);

  const answer = (() => {
    if (question === "Que dois-je anticiper cette semaine ?") {
      if (!week.length && !late.length) return "Rien d’urgent cette semaine.";
      const parts = week.slice(0, 4).map((t) => `${lowerFirst(t.label)} (${t.person.first}, ${when(t.day)}, ${t.role})`);
      const more = week.length > 4 ? `, et ${week.length - 4} autre${week.length - 4 > 1 ? "s" : ""}` : "";
      return `${week.length ? `Cette semaine : ${parts.join(" ; ")}${more}.` : "Rien de prévu cette semaine."}${late.length ? ` Et ${late.length} action${late.length > 1 ? "s" : ""} en retard à rattraper d’abord.` : ""}`;
    }
    if (question === "Qu’est-ce qui est en retard ?") {
      if (!late.length) return "Aucune action en retard. Pour le voir, ajoutez une embauche dans les prochains jours : ses premières étapes seront déjà dépassées.";
      return `${late.length} action${late.length > 1 ? "s" : ""} en retard : ${late.map((t) => `${lowerFirst(t.label)} pour ${t.person.first} (prévue le ${dayMonth(timeOf(t.day))})`).join(" ; ")}.`;
    }
    if (question === "Qui arrive bientôt ?") {
      const arrivals = people.filter((p) => p.kind === "embauche" && dayOf(p.time) >= TODAY).sort((a, b) => a.time - b.time);
      if (!arrivals.length) return "Aucune arrivée prévue.";
      return arrivals.map((p) => `${p.first} arrive le ${dayMonth(p.time)} ; prochaine étape : ${lowerFirst(tasksOf(p, clock).find((t) => !isDone(t))?.label ?? "tout est prêt")}`).join(". ") + ".";
    }
    return null;
  })();

  return (
    <div className={s.app}>
      <div className={s.bar}>
        <span className={s.brand}>
          <Logomark size={18} /> RH Pilot <small>Entreprise fictive</small>
        </span>
        <span className={s.today}>{longDate(timeOf(TODAY))}</span>
      </div>

      <form className={s.ask} onSubmit={onSubmit}>
        <p className={s.askTitle} id={`${uid}-form`}>
          Ajoutez un événement à suivre
        </p>
        <div className={s.fields} role="group" aria-labelledby={`${uid}-form`}>
          <label>
            <span>Événement</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {KINDS[k].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Salarié</span>
            <input value={fullName} maxLength={60} onChange={(e) => setFullName(e.target.value)} placeholder="Prénom et nom" autoComplete="off" />
          </label>
          <label>
            <span>{kind === "embauche" ? "Date d’arrivée" : kind === "fin_periode_essai" ? "Fin de la période d’essai" : "Date de la visite"}</span>
            <input type="date" value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button type="submit">Ajouter au suivi</button>
        </div>
        <p className={s.feedback} data-ok={feedback?.ok} aria-live="polite">
          {feedback?.text ?? ""}
        </p>
      </form>

      <div className={s.grid}>
        <section id="parcours" className={s.panel} aria-labelledby={`${uid}-plan`}>
          <header>
            <h3 id={`${uid}-plan`}>Parcours · {person.name}</h3>
            <span>
              {KINDS[person.kind].label} le {dayMonth(person.time)} · {planDone}/{plan.length} faites
            </span>
          </header>
          <div className={s.progress} aria-hidden="true">
            <i style={{ width: `${(planDone / plan.length) * 100}%`, background: KINDS[person.kind].color }} />
          </div>
          <ol className={s.plan}>
            {plan.map((task) => {
              const finished = isDone(task);
              const overdue = !finished && task.day < TODAY;
              return (
                <li key={task.id} data-done={finished} data-late={overdue}>
                  <button type="button" className={s.check} aria-pressed={finished} aria-label={`${finished ? "Rouvrir" : "Marquer comme faite"} : ${task.label}`} onClick={() => toggle(task)}>
                    {finished ? "✓" : ""}
                  </button>
                  <div>
                    <strong>{task.label}</strong>
                    <span>
                      {task.role}
                      {task.proof ? ` · pièce : ${task.proof.replace(/^(l’|le |la )/, "")}` : ""}
                    </span>
                  </div>
                  <time>
                    {shortDate(timeOf(task.day))}
                    <small>{finished ? "faite" : when(task.day)}</small>
                  </time>
                </li>
              );
            })}
          </ol>
        </section>

        <div className={s.side}>
          <section id="salaries" className={s.panel} aria-labelledby={`${uid}-team`}>
            <header>
              <h3 id={`${uid}-team`}>Équipe</h3>
              <span>{people.length} dossiers</span>
            </header>
            <ul className={s.team}>
              {people.map((p) => {
                const next = tasksOf(p, clock).find((t) => !isDone(t));
                const lateHere = tasksOf(p, clock).some((t) => !isDone(t) && t.day < TODAY);
                return (
                  <li key={p.id}>
                    <button type="button" aria-pressed={p.id === person.id} onClick={() => setSelected(p.id)}>
                      <i style={{ background: KINDS[p.kind].color }} aria-hidden="true" />
                      <span className={s.who}>
                        {p.name}
                        <small>
                          {p.role} · {KINDS[p.kind].label.toLowerCase()}
                        </small>
                      </span>
                      <span className={s.next} data-late={lateHere}>
                        {next ? (lateHere ? "En retard" : when(next.day)) : "À jour"}
                        <small>{next ? next.label : "Parcours terminé"}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="echeances" className={s.panel} aria-labelledby={`${uid}-cal`}>
            <header>
              <h3 id={`${uid}-cal`}>
                {MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1)} {year}
              </h3>
              <span className={s.nav}>
                <button type="button" aria-label="Mois précédent" disabled={monthOffset <= -1} onClick={() => { setMonthOffset((m) => m - 1); setOpenDay(null); }}>
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Mois suivant" disabled={monthOffset >= 3} onClick={() => { setMonthOffset((m) => m + 1); setOpenDay(null); }}>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </span>
            </header>
            <div className={s.cal} aria-label={`Échéances de ${MONTHS[month]} ${year}`}>
              {WEEKDAYS.map((d) => (
                <span key={d} className={s.wd} aria-hidden="true">
                  {d}
                </span>
              ))}
              {cells.map((day, i) => {
                if (day === null) return <span key={`e${i}`} className={s.empty} />;
                const list = byDay.get(day) ?? [];
                return (
                  <button
                    key={day}
                    type="button"
                    className={s.day}
                    data-today={day === TODAY}
                    data-open={openDay === day}
                    data-has={list.length > 0}
                    disabled={!list.length}
                    aria-label={`${dayMonth(timeOf(day))} : ${list.length} échéance${list.length > 1 ? "s" : ""}`}
                    onClick={() => setOpenDay(openDay === day ? null : day)}
                  >
                    <span>{new Date(timeOf(day)).getUTCDate()}</span>
                    <span className={s.dots} aria-hidden="true">
                      {list.slice(0, 3).map((t) => (
                        <i key={t.id} data-done={isDone(t)} style={{ color: KINDS[t.person.kind].color }} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
            {openDay !== null ? (
              <ul className={s.dayList}>
                {(byDay.get(openDay) ?? []).map((t) => (
                  <li key={t.id}>
                    <i style={{ background: KINDS[t.person.kind].color }} aria-hidden="true" />
                    {t.label} · {t.person.first}
                    <small>{isDone(t) ? "faite" : when(t.day)}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.hint}>Choisissez un jour marqué pour voir ses échéances.</p>
            )}
          </section>
        </div>

        <section id="copilote" className={`${s.panel} ${s.copilot}`} aria-labelledby={`${uid}-copilot`}>
          <header>
            <h3 id={`${uid}-copilot`}>Copilote</h3>
            <span>Réponses tirées des données ci-dessus</span>
          </header>
          <div className={s.questions}>
            {QUESTIONS.map((q) => (
              <button key={q} type="button" aria-pressed={question === q} onClick={() => setQuestion(q)}>
                {q}
              </button>
            ))}
          </div>
          <p className={s.answer} aria-live="polite" key={`${question}-${open.length}-${people.length}`}>
            {answer ?? "Posez une question : la réponse s’appuie sur les parcours, les dates et ce qui est déjà fait."}
          </p>
          <p className={s.fine}>Ici, les réponses sont calculées directement à partir de la démonstration. Dans le logiciel, le Copilote répond sur les données de votre entreprise.</p>
        </section>
      </div>
    </div>
  );
}
