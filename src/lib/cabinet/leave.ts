import {
  addDays,
  assertSchedule,
  leaveDaysBetween,
  paidLeaveInterval,
  publicHolidays,
  type WeeklySchedule,
} from "@/lib/payroll/bulletin/calendar";

export type Method = "OUVRES" | "OUVRABLES";
export type LeaveSource = {
  source: "CABINET" | "BULLETIN";
  earned?: number;
  taken?: number;
  asOf: string;
  remaining: number;
  accruing: number | null;
  method: Method;
};
export type LeaveCalendar = {
  method: Method;
  companyWeek: readonly boolean[] | null;
  holidays: { workedSolidarityDay: boolean; alsaceMoselle: boolean };
  profiles: { start: string; end: string | null; week: unknown }[];
  weekdays: string | null;
};
export type RequestDates = { start: string; end: string };
export type LeaveRecord = RequestDates & { id: string; status: string };
export type LeaveCount = { days: string[]; back: string | null; issue: string | null };
export const unitName = (method: Method) => (method === "OUVRES" ? "jours ouvrés" : "jours ouvrables");
export function durationLabel(days: number, method: Method) {
  const unit = days === 1 ? (method === "OUVRES" ? "jour ouvré" : "jour ouvrable") : unitName(method);
  return days.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " " + unit;
}
export const fmtDays = (value: number | null) =>
  value === null ? "À confirmer" : value.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " j";
export const frDay = (day: string) => day.split("-").reverse().join("/");
export const weekdayMask = (value: string) =>
  Array.from({ length: 7 }, (_, i) => value.includes(String(i + 1)));
export const isWeek = (value: string) =>
  /^[1-7]{1,7}$/.test(value) && [...new Set(value)].sort().join("") === value;

function scheduleFor(calendar: LeaveCalendar, day: string) {
  const match = calendar.profiles.find((p) => p.start <= day && (!p.end || p.end >= day));
  const week = match?.week;
  if (Array.isArray(week)) {
    assertSchedule(week);
    return week;
  }
  if (!calendar.weekdays || !isWeek(calendar.weekdays)) return null;
  // Seule la présence est utilisée ici. On ne déduit aucune durée contractuelle.
  return weekdayMask(calendar.weekdays).map(Number) as unknown as WeeklySchedule;
}

export function countLeave(
  calendar: LeaveCalendar,
  dates: RequestDates,
  from = dates.start,
  to = addDays(dates.end, 31),
): LeaveCount {
  try {
    const scheduleAt = (day: string) => scheduleFor(calendar, day);
    const schedule = scheduleAt(dates.start);
    if (!schedule) throw new Error("Les jours de travail du salarié ne sont pas renseignés.");
    const holidays = new Map<string, string>();
    for (let y = Number(dates.start.slice(0, 4)); y <= Number(dates.end.slice(0, 4)) + 1; y++) {
      for (const [d, name] of publicHolidays(y, calendar.holidays)) holidays.set(d, name);
    }
    const interval = paidLeaveInterval({
      absenceStart: dates.start,
      absenceEnd: dates.end,
      windowStart: from,
      windowEnd: to,
      method: calendar.method,
      companyWorkingDays: calendar.companyWeek,
      schedule,
      scheduleAt,
      holidays,
    });
    if (!interval) return { days: [], back: null, issue: null };
    const days: string[] = [];
    for (let day = interval.from; day <= interval.to; day = addDays(day, 1)) {
      if (leaveDaysBetween(day, day, calendar.method, interval.countingSchedule, holidays)) days.push(day);
    }
    return { days, back: interval.next, issue: null };
  } catch (e) {
    return { days: [], back: null, issue: e instanceof Error ? e.message : "Le calendrier est incomplet." };
  }
}

export function projectLeave(
  reference: LeaveSource | null,
  calendar: LeaveCalendar,
  requests: LeaveRecord[],
  today: string,
  proposal?: RequestDates,
) {
  const since = reference ? addDays(reference.asOf, 1) : today;
  const accepted = new Set<string>(),
    waiting = new Set<string>();
  let confirmedUnknown = false,
    waitingUnknown = false;
  const rows = requests
    .filter((r) => r.status !== "REJECTED")
    .map((r) => {
      const count = countLeave(calendar, r, since);
      // Un samedi décompté peut tomber après la date de référence.
      if (r.end < since && !count.days.length) return null;
      const validated = r.status === "VALIDATED";
      if (count.issue) {
        if (validated) confirmedUnknown = true;
        else waitingUnknown = true;
      }
      for (const day of count.days) (validated ? accepted : waiting).add(day);
      return { ...r, days: count.issue ? null : count.days.length, back: count.back };
    })
    .filter((v) => v !== null);
  for (const d of accepted) waiting.delete(d);
  const confirmed = confirmedUnknown ? null : accepted.size;
  const pending = waitingUnknown ? null : waiting.size;
  const available =
    !reference || confirmed === null || pending === null ? null : reference.remaining - confirmed - pending;
  const count = proposal ? countLeave(calendar, proposal) : null;
  const overlap =
    proposal &&
    requests.some((r) => r.status !== "REJECTED" && r.start <= proposal.end && r.end >= proposal.start);
  const included = proposal && reference && proposal.start <= reference.asOf;
  const requested = count && !count.issue && count.back ? count.days.length : null;
  const reason = overlap
    ? "Ces dates recoupent déjà une demande."
    : included
      ? "Ces dates recoupent le solde de référence."
      : count?.issue
        ? "Le calendrier reste à confirmer par les RH."
        : count && !count.back
          ? "Aucun jour de travail prévu sur ces dates. Vérifiez le planning."
          : !reference
            ? "Aucun solde de référence n’a encore été communiqué."
            : available === null
              ? "Le décompte d’une autre demande reste à confirmer."
              : null;
  return {
    reference,
    method: calendar.method,
    confirmed,
    pending,
    available,
    rows,
    estimate: proposal
      ? {
          requested,
          back: count?.back ?? null,
          reason,
          after: reason || available === null || requested === null ? null : available - requested,
          issue: count?.issue ?? null,
        }
      : null,
  };
}
export type LeaveView = ReturnType<typeof projectLeave>;
