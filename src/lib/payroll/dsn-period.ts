import { getParisDateParts } from "@/lib/parisDate";
import { payrollPeriodBlocker } from "./bulletin/coverage";
import { dsnNormForMonth } from "./dsn-norm";

/** Les générateurs sérialisent des jours civils UTC. La date de constitution dépend de l'heure française. */
export function dsnFileDay(now = new Date()): Date {
  const { year, month, day } = getParisDateParts(now);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dsnMonthBlocker(period: { year: number; month: number }): string | null {
  const norm = dsnNormForMonth(period.year);
  const blocker = payrollPeriodBlocker(period);
  if (blocker) return `DSN ${norm} bloquée. ${blocker}`;
  if (period.month === 4) return "La DSN d’avril nécessite les contributions annuelles de l’établissement pour l’exercice précédent. RH Pilot ne les prend pas encore en charge.";
  return null;
}
