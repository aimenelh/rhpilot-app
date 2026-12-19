export type LocationOption = { id: string; name: string; archived?: boolean };
export type Move = { from: string; siteId: string | null; closed?: string | null };
export type LocationMap = Record<string, Move[]>;
export const NO_SITE = "none";
export const cleanName = (s: string) => s.trim().replace(/\s+/g, " ");
export const nameKey = (s: string) =>
  cleanName(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Les changements sont classés du plus récent au plus ancien. Un détachement explicite coupe la période précédente.
export function locationOn(moves: Move[] | undefined, day: string) {
  const m = moves?.find((v) => v.from <= day);
  return m?.siteId && (!m.closed || day < m.closed) ? m.siteId : NO_SITE;
}
export function atSite(moves: Move[] | undefined, day: string, site: string) {
  return !site || locationOn(moves, day) === site;
}
export function siteLabel(options: LocationOption[], id: string) {
  const option = options.find((s) => s.id === id);
  return option ? option.name + (option.archived ? " (archivé)" : "") : "Sans site";
}
export function filterSite(input: unknown, options: LocationOption[]) {
  return typeof input === "string" && (input === NO_SITE || options.some((s) => s.id === input)) ? input : "";
}
