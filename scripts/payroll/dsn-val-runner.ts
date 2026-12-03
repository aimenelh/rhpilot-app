import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { assertDsnValReportAccepted } from "../../src/lib/payroll/dsn-val-report";
import type { DsnNormVersion } from "../../src/lib/payroll/dsn-norm";

/**
 * Lance Dsn-Val en mode batch sur des fichiers synthétiques, pour une version et une norme données.
 * Chaque fichier est traité localement, sans dépôt sur net-entreprises.
 */
export function createDsnValRunner(options: { directory: string | undefined; version: string; norm: DsnNormVersion; label: string }) {
  if (!options.directory) throw new Error(`Définissez le dossier de Dsn-Val Linux 64 bits ${options.version}.`);
  const validator = resolve(options.directory, "Autocontrol-ValidateurModeBatchLinux64.sh");
  const output = mkdtempSync(join(tmpdir(), `rhpilot-dsn-val-${options.norm.toLowerCase()}-`));
  let acceptedCount = 0;

  function validate(name: string, content: string): string {
    const path = join(output, `${name}.dsn`);
    writeFileSync(path, content, { encoding: "latin1", mode: 0o600 });
    // Un espace Eclipse distinct évite les conflits de projet autoctrlprj entre validations.
    execFileSync("bash", [validator, "-data", join(output, `workspace-${name}`), "-nc", "-l", "200", "-o", output, path], { stdio: "pipe", timeout: 120_000 });
    const xml = readFileSync(`${path}.xml`, "utf8");
    if (!xml.includes(`Version : ${options.version}`)) throw new Error(`La version de Dsn-Val diffère de celle validée dans le projet (${options.version}).`);
    return xml;
  }

  /** Les journaux CI ne sont pas toujours consultables : les anomalies remontent aussi en annotations GitHub. */
  function annotate(name: string, report: string): void {
    if (!process.env.GITHUB_ACTIONS) return;
    const text = report.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const anomalies = [...text.matchAll(/S\d\d\.G00\.\d\d\.\d{3}\/(?:CCH|SIG|CSL|CRE)-\d+.{0,400}/g)].map((match) => match[0]).slice(0, 6);
    const body = (anomalies.length > 0 ? anomalies.join(" | ") : text.slice(0, 1500)).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
    console.log(`::error title=Dsn-Val ${options.label} ${name}::${body}`);
  }

  function accept(name: string, content: string): void {
    const report = validate(name, content);
    try { assertDsnValReportAccepted(report, options.norm); } catch (error) { console.error("Rapport synthétique refusé :", name, report); annotate(name, report); throw error; }
    acceptedCount += 1;
    console.log(`Dsn-Val ${options.label} : ${name} accepté.`);
  }

  /** Témoin négatif : l'outil doit réellement détecter un bloc obligatoire supprimé. */
  function expectRejected(name: string, content: string): void {
    const report = validate(name, content);
    let rejected = false;
    try { assertDsnValReportAccepted(report, options.norm); } catch { rejected = true; }
    if (!rejected) throw new Error(`Dsn-Val ${options.label} n'a pas rejeté le témoin invalide ${name}.`);
  }

  return { validate, accept, expectRejected, output, accepted: () => acceptedCount };
}

/**
 * Décale d'un nombre d'années les dates d'une entrée DSN synthétique (périodes « 2026M01 » comprises),
 * sauf la date de naissance, qui doit rester cohérente avec le NIR.
 */
export function shiftDsnYears<T>(value: T, years: number): T {
  const shift = (item: unknown): unknown => {
    if (item instanceof Date) return new Date(Date.UTC(item.getUTCFullYear() + years, item.getUTCMonth(), item.getUTCDate(), item.getUTCHours(), item.getUTCMinutes(), item.getUTCSeconds()));
    if (typeof item === "string") {
      const period = item.match(/^(\d{4})M(\d{2})$/);
      return period ? `${Number(period[1]) + years}M${period[2]}` : item;
    }
    if (Array.isArray(item)) return item.map(shift);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, key === "year" && typeof entry === "number" ? entry + years : key === "birthDate" ? entry : shift(entry)]));
    return item;
  };
  return shift(value) as T;
}
