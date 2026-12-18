import { employed, type ContractSpan, type LeaveSpan } from "./absenceCoverage";
import { assertSchedule, weekdayIndex } from "./payroll/bulletin/calendar";
import { isWeek } from "./cabinet/leave";

export type TeamPattern = {
  manager: { id: string; label: string } | null;
  contracts: { from: string; until: string | null; days: string | null }[];
  weekdays: string | null;
};
export type TeamMember = ContractSpan & { pattern?: TeamPattern };

// Ne transmettre au planning que les jours de travail, sans durée ni rémunération.
export function daysOfWeek(hours: unknown) {
  if (hours == null) return null;
  if (!Array.isArray(hours)) return "";
  try {
    assertSchedule(hours);
  } catch {
    return "";
  } // horaire invalide, à confirmer
  return hours.map((h, i) => (h > 0 ? String(i + 1) : "")).join("");
}
export function managerOptions(people: TeamMember[]) {
  const options = new Map<string, string>();
  for (const p of people) {
    const manager = p.pattern?.manager;
    options.set(manager?.id ?? "none", manager?.label ?? "Sans responsable");
  }
  return [...options].sort((a, b) => a[1].localeCompare(b[1], "fr"));
}
export function inTeam(person: TeamMember, manager: string) {
  return !manager || (person.pattern?.manager?.id ?? "none") === manager;
}
export function dailyPlan<T extends TeamMember>(
  staff: T[],
  leaves: Map<string, LeaveSpan[]>,
  day: string,
  holiday: boolean,
) {
  const active: T[] = [],
    off: T[] = [],
    unknown: T[] = [],
    pending: T[] = [];
  const statuses = new Map<string, string>();
  const digit = String(weekdayIndex(day) + 1);
  let total = 0;
  for (const p of staff) {
    if (!employed(p, day)) continue;
    const pattern = p.pattern;
    const profile = pattern?.contracts.find((c) => c.from <= day && (!c.until || c.until >= day));
    const days = profile?.days ?? pattern?.weekdays;
    const events = (leaves.get(p.id) ?? []).filter((q) => q.start <= day && q.end >= day);
    const absent = events.some((q) => q.approved);
    if (absent) off.push(p);
    if (holiday) {
      statuses.set(p.id, "Jour férié");
      continue;
    }
    if (!days || !isWeek(days)) {
      statuses.set(p.id, "Horaire à confirmer");
      unknown.push(p);
      continue;
    }
    if (!days.includes(digit)) {
      statuses.set(p.id, "Jour non travaillé");
      continue;
    }
    total++;
    if (absent) continue;
    active.push(p);
    if (events.length) pending.push(p);
  }
  return { total, active, off, unknown, pending, statuses, after: active.length - pending.length };
}
export function forecastLabel(plan: ReturnType<typeof dailyPlan>) {
  if (!plan.total) return plan.unknown.length ? "Présences à confirmer" : "Aucune présence prévue";
  return "Présences prévues · " + plan.active.length + " sur " + plan.total;
}
