import { parseIsoDateOnly } from "@/lib/dateOnly";
import { isWeek, type Method } from "./leave";

export type Person = {
  id: string;
  name: string;
  hint: string;
  reference: string;
  weekdays: string;
  hire: string;
  until: string | null;
  demo: boolean;
  updated: string;
};
export type BalanceInput = {
  employeeId: string;
  reference: string;
  asOf: string;
  unit: Method;
  companyWeek: string | null;
  remaining: number;
  accruing: number | null;
};
export type ImportReview = { errors: string[]; values: BalanceInput[]; revision: string; unchanged: number };
export const referencePattern = /^[A-Z0-9][A-Z0-9._/-]{0,31}$/;
export function monthKey(value: unknown): value is string {
  return typeof value === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
}
export function csv(rows: string[][], separator: ";" | "," = ";") {
  const cell = (s: string) => {
    const text = s.replace(/[\n\r\t]+/g, " ");
    const safe = /^[\s\uFEFF]*[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(separator)).join("\r\n") + "\r\n";
}
export const headers = [
  "dossier",
  "matricule",
  "type",
  "date",
  "unite",
  "disponible",
  "acquisition",
  "jours_entreprise",
];
export function balanceTemplate(dossier: string, people: Pick<Person, "reference">[]) {
  return csv([
    headers,
    ...people.filter((p) => p.reference).map((p) => [dossier, p.reference, "CP", "", "", "", "", ""]),
  ]);
}
function splitRow(text: string) {
  const cells: string[] = [];
  let rest = text;
  while (true) {
    const match = /^(?:"((?:[^"]|"")*)"|([^";]*))(;|$)/.exec(rest);
    if (!match) return [];
    cells.push((match[1] ?? match[2]).replace(/""/g, '"').trim());
    if (!match[3]) return cells;
    if (cells.length > headers.length) return [];
    rest = rest.slice(match[0].length);
  }
}
function amount(value: string) {
  return /^\d{1,4}([.,]\d{1,2})?$/.test(value) ? Number(value.replace(",", ".")) : null;
}
export function parseBalances(raw: string, dossier: string, people: Person[], today: string) {
  const values: BalanceInput[] = [],
    errors: string[] = [];
  if (typeof raw !== "string" || raw.length > 500000)
    return { values, errors: ["Fichier absent ou trop volumineux (500 Ko maximum)."] };
  const [head, ...lines] = raw.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const keys = splitRow(head).map((k) => k.toLowerCase());
  if (keys.length !== headers.length || headers.some((k) => !keys.includes(k)))
    return {
      values,
      errors: [
        "Les colonnes ne correspondent pas au modèle. Utilisez le fichier avec séparateur point-virgule.",
      ],
    };
  const byRef = new Map(people.filter((p) => p.reference).map((p) => [p.reference, p]));
  const seen = new Set<string>();
  if (lines.length > 1001) return { values, errors: ["Import limité à 1 000 lignes par fichier."] };
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const fail = (reason: string) => {
      errors.push("Ligne " + (i + 2) + " · " + reason);
    };
    const row = splitRow(line);
    if (row.length !== headers.length) return fail("Nombre de colonnes ou guillemets incorrects.");
    const [org, code, kind, asOf, unit, remaining, accruing, companyWeek] = headers.map(
      (k) => row[keys.indexOf(k)],
    );
    const reference = code.toUpperCase(),
      person = byRef.get(reference);
    if (org !== dossier) return fail("Dossier d’entreprise différent du dossier ouvert.");
    if (!person) return fail("Matricule inconnu. Associez-le à une fiche.");
    if (seen.has(reference)) return fail("Ce matricule figure plusieurs fois dans le fichier.");
    seen.add(reference);
    if (kind !== "CP") return fail("Seuls les congés payés (CP) sont acceptés.");
    if (
      !parseIsoDateOnly(asOf) ||
      asOf > today ||
      asOf < person.hire ||
      (person.until && asOf > person.until)
    )
      return fail("Indiquez une date passée ou du jour, comprise dans le contrat, au format AAAA-MM-JJ.");
    if (unit !== "OUVRES" && unit !== "OUVRABLES") return fail("Choisissez OUVRES ou OUVRABLES.");
    if (unit === "OUVRES" ? !isWeek(companyWeek) || companyWeek.length !== 5 : !!companyWeek)
      return fail(
        "Pour OUVRES, renseignez les cinq jours de l’entreprise (ex. 12345). Pour OUVRABLES, laissez cette colonne vide.",
      );
    const left = amount(remaining),
      current = amount(accruing);
    if (left === null || (accruing && current === null))
      return fail(
        "Solde disponible requis. Utilisez des jours positifs ou nuls avec deux décimales au maximum.",
      );
    values.push({
      employeeId: person.id,
      reference,
      asOf,
      unit,
      companyWeek: companyWeek || null,
      remaining: left,
      accruing: current,
    });
  });
  if (!values.length && !errors.length) errors.push("Ajoutez au moins un solde.");
  return { values, errors };
}

export type CabinetRow = {
  key: string;
  employeeId: string;
  employee: string;
  reference: string;
  code: string;
  label: string;
  amount: number;
  unit: string;
  start: string;
  end: string;
  source: "Congés" | "Absences" | "Cabinet" | "Paie";
  sourceId: string;
};
export type Changes = ReturnType<typeof compareRows>;
export function compareRows(before: CabinetRow[], after: CabinetRow[]) {
  const old = new Map(before.map((r) => [r.key, r]));
  const current = new Map(after.map((r) => [r.key, r]));
  const changes: { before?: CabinetRow; after?: CabinetRow }[] = [];
  for (const entry of after) {
    const prior = old.get(entry.key);
    if (!prior || JSON.stringify(cells(prior)) !== JSON.stringify(cells(entry)))
      changes.push({ before: prior, after: entry });
  }
  for (const entry of before) if (!current.has(entry.key)) changes.push({ before: entry });
  return changes;
}
function cells(row: CabinetRow) {
  return [
    row.reference,
    row.employee,
    row.code,
    row.label,
    String(row.amount).replace(".", ","),
    row.unit,
    row.start,
    row.end,
    row.source,
    row.key,
  ];
}
export const BATCH_FORMAT = "RH Pilot CSV 1";
export function batchCsv(
  id: string,
  month: string,
  version: number,
  destination: string,
  rows: CabinetRow[],
) {
  return csv([
    [
      "Lot",
      "Mois",
      "Version",
      "Dossier",
      "Matricule",
      "Salarié",
      "Code RH Pilot",
      "Libellé",
      "Valeur",
      "Unité",
      "Du",
      "Au",
      "Origine",
      "Identifiant ligne",
    ],
    ...rows.map((r) => [id, month, String(version), destination, ...cells(r)]),
  ]);
}
export type BatchInfo = {
  trace: { at: string; by: string; label: string }[];
  id: string;
  month: string;
  version: number;
  destination: string;
  created: string;
  actor: string;
  checksum: string;
  count: number;
  stage: "READY" | "DOWNLOAD" | "SENT" | "CHECKED";
  current: boolean;
};
export type Worksheet = {
  month: string;
  periodId: string | null;
  revision: string;
  contentRevision: string;
  rows: CabinetRow[];
  issues: { message: string; href: string }[];
  pending: number;
  history: BatchInfo[];
  changes: Changes;
  base: number | null;
  destination: string;
  payroll: boolean;
  demo: boolean;
};
