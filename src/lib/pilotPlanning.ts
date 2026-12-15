import { parseIsoDateOnly } from "./dateOnly";
import { getParisDateParts } from "./parisDate";

export type Stage = {
  id: string;
  label: string;
  date: string;
  updated: string;
  status: string;
  deadlineType: string;
  assigned: string | null;
  proof: boolean;
  attached: boolean;
};
export type Journey = {
  id: string;
  name: string;
  person: string;
  key: string;
  title: string;
  start: string;
  stages: Stage[];
};
export type DateEdit = { id: string; from: string; to: string; updated: string };
export type EditResult = { error: string } | { changes: DateEdit[]; receipt: string };
export function dateKey(instant: Date) {
  const { year, month, day } = getParisDateParts(instant);
  return [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}
export const asDay = (day: string) => new Date(day + "T00:00:00.000Z");
export const addDays = (day: string, n: number) => new Date(+asDay(day) + 86400000 * n).toISOString().slice(0, 10);
export const shortDate = (day: string) =>
  asDay(day).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
export const closedStage = (s: { status: string }) => s.status === "DONE" || s.status === "CANCELLED";
export function restriction(s: { status: string; deadlineType: string; attached: boolean }) {
  if (closedStage(s)) return "Étape terminée ou annulée";
  if (s.deadlineType === "LEGAL_DEADLINE") return "Échéance légale";
  if (s.attached) return "Un justificatif est déjà déposé";
  return "";
}
export function shiftPreview(stages: Stage[], picked: Stage, to: string, linked: boolean): DateEdit[] {
  if (!parseIsoDateOnly(to) || to === picked.date || restriction(picked)) return [];
  const days = (+asDay(to) - +asDay(picked.date)) / 86400000;
  return stages
    .filter((s) => s.id === picked.id || (linked && s.deadlineType === "ORGANIZATIONAL_DEFAULT" && !restriction(s)))
    .map((s) => ({
      id: s.id,
      updated: s.updated,
      from: s.date,
      to: addDays(s.date, days),
    }));
}
export function validateShift(changes: DateEdit[], today: string) {
  if (!Array.isArray(changes) || changes.length < 1 || changes.length > 100)
    return "Vérifiez les étapes sélectionnées.";
  const seen = new Set<string>();
  for (const c of changes) {
    if (
      !c ||
      typeof c.id !== "string" ||
      !c.id ||
      c.id.length > 120 ||
      seen.has(c.id) ||
      typeof c.updated !== "string" ||
      typeof c.from !== "string" ||
      typeof c.to !== "string" ||
      c.to === c.from ||
      !parseIsoDateOnly(c.to) ||
      !parseIsoDateOnly(c.from) ||
      c.to.length !== 10 ||
      c.from.length !== 10
    )
      return "Les dates ou les étapes sont incorrectes.";
    if (c.to < today) return "Une échéance passerait avant aujourd’hui.";

    seen.add(c.id);
  }
  return "";
}
export function tint(key: string) {
  if (/essai/.test(key)) return "lilas";
  if (/visite|medical/.test(key)) return "bleu";
  if (/conge|absence|arret/.test(key)) return "vert";
  if (/embauche|arrive/.test(key)) return "corail";
  return "ocre";
}
