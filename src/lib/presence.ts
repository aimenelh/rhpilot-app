import { asDay, addDays } from "./pilotPlanning";
import { publicHolidays, type HolidayOptions } from "./payroll/bulletin/calendar";
import { employed, type ContractSpan, type LeaveSpan } from "./absenceCoverage";

export type PresenceLeave = LeaveSpan & { id: string; type: string };
export type Milestone = { employeeId: string; day: string; id: string; label: string };
export type DayRange = { employeeId: string; start: string; end: string };
export const leavePalette: Record<string, { label: string; code: string; color: string; wash: string }> = {
  PAID_LEAVE: { label: "Congés payés", code: "CP", color: "#19765f", wash: "#e1f4eb" },
  PATERNITY: { label: "Congé paternité", code: "PAT", color: "#6045b1", wash: "#eee8ff" },
  RTT: { label: "RTT", code: "RTT", color: "#225fa6", wash: "#e2effd" },
  SICK_LEAVE: { label: "Maladie", code: "MAL", color: "#93520b", wash: "#fff0d3" },
  WORK_ACCIDENT: { label: "Accident du travail", code: "AT", color: "#b13f27", wash: "#ffe6dd" },
  UNPAID_LEAVE: { label: "Sans solde", code: "SS", color: "#495c77", wash: "#e4e9ef" },
  FAMILY_EVENT: { label: "Événement familial", code: "EF", color: "#376723", wash: "#e6f4d8" },
  MATERNITY: { label: "Congé maternité", code: "MAT", color: "#a12d65", wash: "#ffe3f2" },
  OTHER: { label: "Autre absence", code: "AUT", color: "#52504c", wash: "#eeece8" },
};
export const paletteFor = (code: string) => leavePalette[code] ?? leavePalette.OTHER;
const years = new Map<string, ReturnType<typeof publicHolidays>>();
export function holiday(day: string, options?: HolidayOptions) {
  const year = Number(day.slice(0, 4));
  const key = [year, !!options?.workedSolidarityDay, !!options?.alsaceMoselle].join("-");
  if (!years.has(key)) years.set(key, publicHolidays(year, options));
  return years.get(key)!.has(day);
}
export function weekday(day: string, options?: HolidayOptions) {
  const n = asDay(day).getUTCDay();
  return n !== 0 && n !== 6 && !holiday(day, options);
}
export function advance(day: string, steps: number, all: boolean, options?: HolidayOptions) {
  if (all) return addDays(day, steps);
  for (let n = 0; n < Math.abs(steps); ) {
    day = addDays(day, Math.sign(steps));
    if (weekday(day, options)) n++;
  }
  return day;
}
export function dateStrip(first: string, count: number, all: boolean, options?: HolidayOptions) {
  return Array.from({ length: count }, (_, i) => advance(first, i, all, options));
}
export function canSelect(person: ContractSpan, occupied: LeaveSpan[], a: string, b: string): DayRange | null {
  const [start, end] = [a, b].sort();
  return employed(person, start) &&
    employed(person, end) &&
    !occupied.some((s) => s.employeeId === person.id && s.start <= end && s.end >= start)
    ? { employeeId: person.id, start, end }
    : null;
}
export function groupByPerson<T extends { employeeId: string }>(list: T[]) {
  const index = new Map<string, T[]>();
  for (const item of list) {
    const rows = index.get(item.employeeId) ?? [];
    rows.push(item);
    index.set(item.employeeId, rows);
  }
  return index;
}
