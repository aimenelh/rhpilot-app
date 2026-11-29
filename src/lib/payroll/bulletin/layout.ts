/**
 * Rubriques du bulletin de paie rénové (arrêté du 25 février 2016 dans sa rédaction
 * issue de l'arrêté du 31 janvier 2023, article 1), partagées par le PDF et l'aperçu
 * à l'écran : le salarié et l'employeur voient les mêmes lignes, dans le même ordre.
 *
 * Règles de présentation retenues (BOSS, rubrique « Bulletin de paie ») :
 * - aucune ligne de détail dans « Cotisations et contributions sociales obligatoires » ;
 *   le détail des lignes regroupées figure en annexe ;
 * - la prévoyance, même rendue obligatoire par un accord, et la retraite supplémentaire
 *   vont dans « Cotisations et contributions sociales facultatives » ; seule la
 *   complémentaire frais de santé reste dans « Santé » ;
 * - « CSG/CRDS sur les revenus non imposables » ne reçoit que la CSG/CRDS des heures
 *   exonérées ; les autres CSG/CRDS suivent leur traitement fiscal.
 *
 * Aucun calcul ici : les lignes du moteur sont rangées, jamais recalculées.
 */
import type { PayslipLine } from "./types";

export type LayoutLine = Pick<PayslipLine, "code" | "label" | "section" | "base" | "quantity" | "unit" | "rate" | "employerRate" | "amount" | "employerAmount" | "detail">;
export type LayoutInput = { lines: readonly LayoutLine[]; totals: { employeeContributions: number; employerContributions: number } };

/** Fraction d'une ligne du moteur rangée dans une rubrique. Une ligne peut être partagée (CET, CRDS des heures exonérées). */
export type RubricPart = {
  label: string;
  base?: number;
  rate?: number;
  employerRate?: number;
  amount: number;
  employerAmount: number;
  /** Déduction forfaitaire patronale : nombre d'heures et montant par heure, au lieu d'une base et d'un taux. */
  perHour?: { quantity: number; unit?: PayslipLine["unit"]; amount: number };
};

export type RubricKey =
  | "MALADIE" | "FRAIS_SANTE" | "ATMP" | "VIEILLESSE_PLAF" | "VIEILLESSE_DEPLAF" | "RETRAITE_T1" | "RETRAITE_T2"
  | "FAMILLE" | "CHOMAGE" | "APEC" | "AUTRES_CHARGES" | "STATUTAIRES" | "CSG_DEDUCTIBLE" | "CSG_NON_DEDUCTIBLE" | "CSG_NON_IMPOSABLE"
  | "EXONERATIONS" | "PREVOYANCE" | "PREVOYANCE_T2" | "RETRAITE_SUPPLEMENTAIRE";

/** Rubriques « Cotisations et contributions sociales obligatoires », dans l'ordre du modèle. */
export const MANDATORY_RUBRICS: ReadonlyArray<{ key: RubricKey; label: string; group?: "Santé" | "Retraite"; employerOnly?: boolean }> = [
  { key: "MALADIE", label: "Sécurité Sociale Maladie Maternité Invalidité Décès", group: "Santé" },
  { key: "FRAIS_SANTE", label: "Complémentaire garanties frais de santé obligatoire", group: "Santé" },
  { key: "ATMP", label: "Accidents du travail & maladies professionnelles" },
  { key: "VIEILLESSE_PLAF", label: "Sécurité Sociale Vieillesse plafonnée", group: "Retraite" },
  { key: "VIEILLESSE_DEPLAF", label: "Sécurité Sociale Vieillesse déplafonnée", group: "Retraite" },
  { key: "RETRAITE_T1", label: "Retraite complémentaire, CEG et CET T1", group: "Retraite" },
  { key: "RETRAITE_T2", label: "Retraite complémentaire, CEG et CET T2", group: "Retraite" },
  { key: "FAMILLE", label: "Famille" },
  { key: "CHOMAGE", label: "Assurance chômage" },
  { key: "APEC", label: "Apec" },
  { key: "AUTRES_CHARGES", label: "Autres charges dues par l'employeur", employerOnly: true },
  { key: "STATUTAIRES", label: "Cotisations statutaires ou prévues par la convention collective" },
  { key: "CSG_DEDUCTIBLE", label: "CSG déductible de l'impôt sur le revenu" },
  { key: "CSG_NON_DEDUCTIBLE", label: "CSG/CRDS non déductible de l'impôt sur le revenu" },
  { key: "CSG_NON_IMPOSABLE", label: "CSG/CRDS sur les revenus non imposables" },
];

const OPTIONAL_LABEL = "Prévoyance, Incapacité, Invalidité, Décès, Autres";

/** Rubriques « Cotisations et contributions sociales facultatives » présentes, avec leur libellé (détail par tranche admis). */
export function optionalRubrics(rubrics: Map<RubricKey, RubricPart[]>): Array<{ key: RubricKey; label: string; parts: RubricPart[] }> {
  const split = rubrics.has("PREVOYANCE_T2");
  const all: Array<[RubricKey, string]> = [
    ["PREVOYANCE", split ? `${OPTIONAL_LABEL} T1` : OPTIONAL_LABEL],
    ["PREVOYANCE_T2", `${OPTIONAL_LABEL} T2`],
    ["RETRAITE_SUPPLEMENTAIRE", "Retraite supplémentaire"],
  ];
  return all.flatMap(([key, label]) => {
    const parts = rubrics.get(key);
    return parts?.length ? [{ key, label, parts }] : [];
  });
}

const DIRECT: Record<string, RubricKey> = {
  MALADIE: "MALADIE",
  MALADIE_ALSACE_MOSELLE: "MALADIE",
  SANTE: "FRAIS_SANTE",
  ATMP: "ATMP",
  VIEILLESSE_PLAF: "VIEILLESSE_PLAF",
  VIEILLESSE_DEPLAF: "VIEILLESSE_DEPLAF",
  RETRAITE_T1: "RETRAITE_T1",
  RETRAITE_T2: "RETRAITE_T2",
  FAMILLE: "FAMILLE",
  CHOMAGE: "CHOMAGE",
  AGS: "CHOMAGE",
  APEC: "APEC",
  CSG_DEDUCTIBLE: "CSG_DEDUCTIBLE",
  CSG_RUPTURE_DEDUCTIBLE: "CSG_DEDUCTIBLE",
  CSG_CRDS_RUPTURE_NON_DEDUCTIBLE: "CSG_NON_DEDUCTIBLE",
  // Revenu exonéré d'impôt : la CSG n'y est pas déductible (BOSS : seules les heures exonérées vont en « non imposables »).
  CSG_CRDS_RUPTURE_EXONEREE_IR: "CSG_NON_DEDUCTIBLE",
  CSG_NON_IMPOSABLE: "CSG_NON_IMPOSABLE",
  PREVOYANCE: "PREVOYANCE",
  PREVOYANCE_T2: "PREVOYANCE_T2",
};

/** Libellés de détail (annexe) quand celui du moteur ne suffit pas à reconnaître la ligne. */
const DETAIL_LABELS: Record<string, string> = {
  MALADIE: "Maladie, maternité, invalidité, décès (part employeur)",
  MALADIE_ALSACE_MOSELLE: "Régime local Alsace-Moselle (part salariale)",
  RETRAITE_T1: "Agirc-Arrco et CEG, tranche 1",
  RETRAITE_T2: "Agirc-Arrco et CEG, tranche 2",
  CHOMAGE: "Assurance chômage",
  AGS: "AGS (garantie des salaires)",
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function partOf(line: LayoutLine, overrides: Partial<RubricPart> = {}): RubricPart {
  const perHour = line.code === "DEDUCTION_HS_PATRONALE";
  return {
    label: DETAIL_LABELS[line.code] ?? line.label,
    base: perHour ? undefined : line.base,
    rate: line.rate,
    employerRate: perHour ? undefined : line.employerRate,
    amount: line.amount ?? 0,
    employerAmount: line.employerAmount ?? 0,
    perHour: perHour && line.quantity !== undefined ? { quantity: line.quantity, unit: line.unit, amount: line.employerRate ?? 0 } : undefined,
    ...overrides,
  };
}

export class BulletinLayoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BulletinLayoutError";
  }
}

/**
 * Range chaque cotisation dans une rubrique. Une ligne inconnue bloque l'édition :
 * l'oublier ferait mentir les totaux du bulletin.
 */
export function classifyContributions(result: LayoutInput): Map<RubricKey, RubricPart[]> {
  const rubrics = new Map<RubricKey, RubricPart[]>();
  const add = (key: RubricKey, part: RubricPart) => rubrics.set(key, [...(rubrics.get(key) ?? []), part]);
  const contributions = result.lines.filter((line) => line.section !== "GROSS" && line.section !== "NET_ITEMS");
  const byCode = (code: string) => contributions.find((line) => line.code === code);

  for (const line of contributions) {
    if (line.section === "EXONERATIONS") { add("EXONERATIONS", partOf(line)); continue; }
    if (line.section === "AUTRES_EMPLOYEUR") { add("AUTRES_CHARGES", partOf(line, { rate: undefined })); continue; }

    if (line.code === "CET") {
      // La CET s'ajoute aux lignes de tranche 1 et de tranche 2, au prorata de leurs assiettes.
      const t1 = byCode("RETRAITE_T1")?.base ?? 0;
      const t2 = byCode("RETRAITE_T2")?.base ?? 0;
      const share = t1 + t2 > 0 ? t1 / (t1 + t2) : 1;
      const amount1 = round2((line.amount ?? 0) * share);
      const employer1 = round2((line.employerAmount ?? 0) * share);
      const base1 = line.base !== undefined ? round2(line.base * share) : undefined;
      add("RETRAITE_T1", partOf(line, { label: "Contribution d'équilibre technique, part tranche 1", base: base1, amount: amount1, employerAmount: employer1 }));
      if (share < 1) add("RETRAITE_T2", partOf(line, { label: "Contribution d'équilibre technique, part tranche 2", base: line.base !== undefined && base1 !== undefined ? round2(line.base - base1) : undefined, amount: round2((line.amount ?? 0) - amount1), employerAmount: round2((line.employerAmount ?? 0) - employer1) }));
      continue;
    }

    if (line.code === "CSG_CRDS_NON_DEDUCTIBLE") {
      // La CRDS des heures exonérées est calculée sur cette ligne ; elle relève de « revenus non imposables ».
      const crdsBase = typeof line.detail?.crdsBase === "number" ? line.detail.crdsBase : line.base ?? 0;
      const overtimeBase = round2(crdsBase - (line.base ?? 0));
      const overtimeCsg = byCode("CSG_NON_IMPOSABLE");
      const deductible = byCode("CSG_DEDUCTIBLE");
      if (overtimeBase > 0.005 && overtimeCsg?.rate !== undefined && deductible?.rate !== undefined && line.rate !== undefined) {
        const crdsRate = Math.round((line.rate - (overtimeCsg.rate - deductible.rate)) * 1e6) / 1e6;
        const crds = round2(overtimeBase * crdsRate);
        add("CSG_NON_DEDUCTIBLE", partOf(line, { amount: round2((line.amount ?? 0) - crds) }));
        add("CSG_NON_IMPOSABLE", { label: "CRDS sur les heures supplémentaires et complémentaires exonérées", base: overtimeBase, rate: crdsRate, amount: crds, employerAmount: 0 });
      } else {
        add("CSG_NON_DEDUCTIBLE", partOf(line));
      }
      continue;
    }

    const key = DIRECT[line.code];
    if (!key) throw new BulletinLayoutError(`La cotisation « ${line.label} » (${line.code}) n'a pas de rubrique dans le modèle de bulletin : édition bloquée.`);
    add(key, partOf(line));
  }

  // Les rubriques doivent redonner exactement les totaux du moteur.
  const parts = [...rubrics.values()].flat();
  const employee = round2(parts.reduce((total, part) => total + part.amount, 0));
  const employer = round2(parts.reduce((total, part) => total + part.employerAmount, 0));
  if (Math.abs(employee - result.totals.employeeContributions) > 0.011 || Math.abs(employer - result.totals.employerContributions) > 0.011) {
    throw new BulletinLayoutError("Les rubriques du bulletin ne redonnent pas le total des cotisations calculé : édition bloquée.");
  }
  return rubrics;
}

export type RubricValue = { base?: number; rate?: number; employerRate?: number; amount: number; employerAmount: number };

/** Une rubrique regroupée : base et taux affichés seulement s'ils restent exacts. */
export function aggregateRubric(parts: readonly RubricPart[]): RubricValue {
  const amount = round2(parts.reduce((total, part) => total + part.amount, 0));
  const employerAmount = round2(parts.reduce((total, part) => total + part.employerAmount, 0));
  if (parts.length === 1) return { base: parts[0].base, rate: parts[0].rate, employerRate: parts[0].employerRate, amount, employerAmount };
  const sum = (values: Array<number | undefined>) => (values.some((value) => value !== undefined) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : undefined);
  if (parts.every((part) => part.base !== undefined)) {
    const first = parts[0].base!;
    if (parts.every((part) => Math.abs(part.base! - first) < 0.011)) {
      return { base: first, rate: sum(parts.map((part) => part.rate)), employerRate: sum(parts.map((part) => part.employerRate)), amount, employerAmount };
    }
    const sameRates = parts.every((part) => part.rate === parts[0].rate && part.employerRate === parts[0].employerRate);
    if (sameRates) return { base: round2(parts.reduce((total, part) => total + part.base!, 0)), rate: parts[0].rate, employerRate: parts[0].employerRate, amount, employerAmount };
  }
  // Assiettes et taux différents : seuls les montants globaux sont exacts (BOSS, lignes agrégées).
  return { amount, employerAmount };
}

/** Rubriques détaillées en annexe : plusieurs lignes réunies, ou un libellé qui ne dit pas lesquelles. */
export function annexGroups(rubrics: Map<RubricKey, RubricPart[]>): Array<{ label: string; parts: RubricPart[] }> {
  const groups: Array<{ label: string; parts: RubricPart[] }> = [];
  for (const rubric of MANDATORY_RUBRICS) {
    const parts = rubrics.get(rubric.key) ?? [];
    if (parts.length > 1 || (rubric.key === "AUTRES_CHARGES" && parts.length > 0)) groups.push({ label: rubric.label, parts });
  }
  const exemptions = rubrics.get("EXONERATIONS") ?? [];
  if (exemptions.length > 0) groups.push({ label: "Exonérations et allègements de cotisations", parts: exemptions });
  return groups;
}

export type NetCategory = "TRANSPORT" | "TITRES" | "CHEQUES" | "AUTRES";
export const NET_CATEGORIES: ReadonlyArray<{ key: NetCategory; label: string }> = [
  { key: "TRANSPORT", label: "Frais de transports" },
  { key: "TITRES", label: "Titres-restaurant" },
  { key: "CHEQUES", label: "Chèques vacances" },
  { key: "AUTRES", label: "Autres" },
];

export function netCategory(line: Pick<PayslipLine, "code">): NetCategory {
  if (line.code === "PUBLIC_TRANSPORT" || line.code === "SUSTAINABLE_MOBILITY") return "TRANSPORT";
  if (line.code.startsWith("MEAL_VOUCHER")) return "TITRES";
  if (line.code === "HOLIDAY_VOUCHER") return "CHEQUES";
  return "AUTRES";
}

/** Libellé d'un élément net sous sa rubrique : le préfixe de la rubrique est retiré (« Titres-restaurant : part salariale »). */
export function netItemLabel(line: Pick<PayslipLine, "label">, category: NetCategory): string {
  const prefix = NET_CATEGORIES.find((candidate) => candidate.key === category)?.label ?? "";
  const label = prefix && line.label.startsWith(`${prefix} : `) ? line.label.slice(prefix.length + 3) : line.label;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
