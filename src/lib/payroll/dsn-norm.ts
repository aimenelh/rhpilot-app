/**
 * Version de la norme NEODeS et nomenclature d'activité (code APE) d'un fichier DSN.
 *
 * Sources : note différentielle CT2026.1 / CT2027.1 (dsn-P27V01-note-differentielle) et
 * actualité net-entreprises « Nouvelle nomenclature NAF à compter de janvier 2027 ».
 * Le relevé détaillé des changements est dans docs/payroll/dsn-p27v01.md.
 */

export type DsnNormVersion = "P26V01" | "P27V01";

const NORM_BY_YEAR: Readonly<Record<number, DsnNormVersion>> = { 2026: "P26V01", 2027: "P27V01" };

function normForYear(year: number, what: string): DsnNormVersion {
  const norm = NORM_BY_YEAR[year];
  if (!norm) throw new Error(`DSN bloquée : aucune norme DSN n'est prise en charge pour ${what} ${year}.`);
  return norm;
}

/** DSN mensuelle : la norme est celle de l'année du mois principal déclaré (décembre 2026 reste en P26V01). */
export function dsnNormForMonth(year: number): DsnNormVersion {
  return normForYear(year, "le mois principal déclaré");
}

/** Signalement d'événement : la norme est celle de l'année de constitution du fichier. */
export function dsnNormForEventFile(fileDate: Date): DsnNormVersion {
  if (!(fileDate instanceof Date) || Number.isNaN(fileDate.getTime())) throw new Error("DSN bloquée : la date de constitution du fichier est invalide.");
  return normForYear(fileDate.getUTCFullYear(), "un signalement constitué en");
}

/** En P27V01, les codes APEN (S21.G00.06.003) et APET (S21.G00.11.002) ne sont plus déclarés. */
export function dsnDeclaresApeCodes(norm: DsnNormVersion): boolean {
  return norm === "P26V01";
}

/**
 * À partir de la mise en production DSN de janvier 2027, la NAF 2025 s'applique quelle que soit
 * la norme : une DSN de décembre 2026 (P26V01) constituée en janvier 2027 porte des codes NAF 2025.
 */
export function apeNomenclatureFor(fileDate: Date): "NAF_REV2" | "NAF_2025" {
  if (!(fileDate instanceof Date) || Number.isNaN(fileDate.getTime())) throw new Error("DSN bloquée : la date de constitution du fichier est invalide.");
  return fileDate.getUTCFullYear() >= 2027 ? "NAF_2025" : "NAF_REV2";
}

/**
 * Contrôle de forme d'un code APE selon la nomenclature attendue. Les deux nomenclatures ne
 * partagent aucun code : les sous-classes NAF 2025 finissent par Y (classe non subdivisée) ou par
 * G, H, J, K, L ; celles de la NAF rév. 2 par Z ou par A à F.
 */
export function assertApeCode(value: string, label: string, nomenclature: "NAF_REV2" | "NAF_2025"): string {
  const normalized = value.replace(/[.\s]+/g, "").toUpperCase();
  if (!/^\d{4}[A-Z]$/.test(normalized)) throw new Error(`DSN bloquée : ${label} doit respecter le format NAF sur 5 caractères.`);
  const naf2025 = /[GHJKLY]$/.test(normalized);
  if (nomenclature === "NAF_2025" && !naf2025) {
    throw new Error(`DSN bloquée : ${label} (${normalized}) relève de l'ancienne nomenclature. Depuis janvier 2027, la DSN attend le code APE en NAF 2025 (affiché sur sirene.gouv.fr) : mettez-le à jour dans les réglages DSN et la configuration de l'organisation.`);
  }
  if (nomenclature === "NAF_REV2" && !/[A-FZ]$/.test(normalized)) {
    throw new Error(`DSN bloquée : ${label} (${normalized}) est un code NAF 2025, qui ne s'applique qu'aux DSN constituées à partir de janvier 2027. Utilisez encore le code NAF rév. 2 pour ce fichier.`);
  }
  return normalized;
}

/** S21.G00.30.006 en P27V01 : année de naissance limitée aux années 19xx et 20xx. */
export function assertDsnBirthYear(birthDate: Date, norm: DsnNormVersion): void {
  if (norm !== "P27V01") return;
  const year = birthDate.getUTCFullYear();
  if (year < 1900 || year > 2099) throw new Error("DSN bloquée : l'année de naissance du salarié doit être comprise entre 1900 et 2099.");
}
