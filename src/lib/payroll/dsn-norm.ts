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

export type ApeNomenclature = "NAF_REV2" | "NAF_2025";

/**
 * Nomenclatures admises pour les codes APE d'un fichier P26V01.
 *
 * net-entreprises annonce que la NAF 2025 s'applique dès la production DSN de janvier 2027,
 * « quelle que soit la version de norme », sans préciser la rubrique. Or Dsn-Val 2026.1.0.19,
 * outil officiel de la norme P26V01, refuse un code NAF 2025 en S21.G00.06.003 et S21.G00.11.002
 * (CRE-11, table NAF rév. 2), quelle que soit la date du fichier : contrôle en CI du 3 décembre 2026.
 * Un fichier constitué en 2026 reste donc en NAF rév. 2 ; à partir de janvier 2027, les deux
 * nomenclatures sont admises et le choix est signalé à l'utilisateur.
 */
export function apeNomenclaturesFor(fileDate: Date): readonly ApeNomenclature[] {
  if (!(fileDate instanceof Date) || Number.isNaN(fileDate.getTime())) throw new Error("DSN bloquée : la date de constitution du fichier est invalide.");
  return fileDate.getUTCFullYear() >= 2027 ? ["NAF_REV2", "NAF_2025"] : ["NAF_REV2"];
}

/** Les deux nomenclatures ne partagent aucun code : NAF 2025 finit par Y ou G à L, NAF rév. 2 par Z ou A à F. */
export function apeNomenclatureOf(code: string): ApeNomenclature | null {
  if (/^\d{4}[GHJKLY]$/.test(code)) return "NAF_2025";
  if (/^\d{4}[A-FZ]$/.test(code)) return "NAF_REV2";
  return null;
}

/** Contrôle de forme d'un code APE et de sa nomenclature. */
export function assertApeCode(value: string, label: string, accepted: readonly ApeNomenclature[]): string {
  const normalized = value.replace(/[.\s]+/g, "").toUpperCase();
  if (!/^\d{4}[A-Z]$/.test(normalized)) throw new Error(`DSN bloquée : ${label} doit respecter le format NAF sur 5 caractères.`);
  const nomenclature = apeNomenclatureOf(normalized);
  if (!nomenclature) throw new Error(`DSN bloquée : ${label} (${normalized}) n'appartient ni à la NAF rév. 2 ni à la NAF 2025.`);
  if (!accepted.includes(nomenclature)) {
    throw new Error(`DSN bloquée : ${label} (${normalized}) est un code NAF 2025, qui ne s'applique pas à une DSN constituée avant janvier 2027. Utilisez le code NAF rév. 2 pour ce fichier.`);
  }
  return normalized;
}

/** S21.G00.30.006 en P27V01 : année de naissance limitée aux années 19xx et 20xx. */
export function assertDsnBirthYear(birthDate: Date, norm: DsnNormVersion): void {
  if (norm !== "P27V01") return;
  const year = birthDate.getUTCFullYear();
  if (year < 1900 || year > 2099) throw new Error("DSN bloquée : l'année de naissance du salarié doit être comprise entre 1900 et 2099.");
}

/** Années dont la structure est connue. La disponibilité des montants relève du moteur de paie. */
export const DSN_YEARS: readonly number[] = Object.keys(NORM_BY_YEAR).map(Number).sort((a, b) => b - a);

export function selectDsnYear(requested: string | string[] | undefined, latestLockedYear: number | undefined, currentYear: number): number {
  const selected = DSN_YEARS.find((year) => String(year) === requested);
  if (selected) return selected;
  if (latestLockedYear && DSN_YEARS.includes(latestLockedYear)) return latestLockedYear;
  return DSN_YEARS.find((year) => year <= currentYear) ?? DSN_YEARS[DSN_YEARS.length - 1];
}
