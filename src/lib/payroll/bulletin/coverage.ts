import { parseIsoDateOnly } from "@/lib/dateOnly";
import { monthBounds, toIsoDay } from "./calendar";
import { ENGINE_FIRST_SUPPORTED_DAY, ENGINE_LAST_SUPPORTED_DAY, MissingParameterError } from "./params";

type Month = { year: number; month: number };

/** Période d'emploi, indépendante du jour de versement et de la date d'édition de la DSN. */
export function payrollPeriodBlocker({ year, month }: Month): string | null {
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
    return "La période de paie est invalide.";
  }
  const { first, last } = monthBounds(year, month);
  if (first < ENGINE_FIRST_SUPPORTED_DAY) {
    return `Le moteur de bulletin couvre les périodes à compter du ${ENGINE_FIRST_SUPPORTED_DAY.split("-").reverse().join("/")}.`;
  }
  if (last > ENGINE_LAST_SUPPORTED_DAY) {
    return `Le calcul reste indisponible tant que les paramètres légaux de ${year} ne sont pas tous validés dans RH Pilot.`;
  }
  return null;
}

export function assertPayrollPeriodSupported(period: Month): void {
  const blocker = payrollPeriodBlocker(period);
  if (blocker) throw new MissingParameterError(blocker);
}

/** Les dates de paie sont des jours civils. Une date impossible ne doit jamais changer de barème par normalisation. */
export function parsePaymentDate(day: string): Date {
  const date = typeof day === "string" && parseIsoDateOnly(day);
  if (!date || toIsoDay(date) !== day) throw new Error("La date de paiement est invalide.");
  return date;
}

/** Les anciens calculs utilisaient le dernier jour du mois, avant la saisie du jour du virement. */
export function assertLockedPaymentDate(calculated: string, actual: string, explicit?: string): void {
  parsePaymentDate(calculated);
  parsePaymentDate(actual);
  if (calculated.slice(0, 7) !== actual.slice(0, 7) ||
      (explicit != null && (explicit !== actual || calculated !== actual))) {
    throw new Error("La date de paiement ne correspond pas au calcul verrouillé. Rouvrez le mois et recalculez la paie avec la date de versement prévue.");
  }
}
