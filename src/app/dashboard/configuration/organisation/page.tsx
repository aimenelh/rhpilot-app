import { validateMaintenanceRule } from "@/lib/payroll/bulletin/maintenance-settings";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { Editor } from "./Editor";
import "../settings.css";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import { Input, Select } from "@/components/ui/Field";
import { countThresholdHeadcount } from "@/lib/payroll/headcount";
import { refreshOrganizationFromRegistry } from "../../settings/organizationActions";
import { CollectiveAgreementFields } from "./CollectiveAgreementFields";
import { PayrollSettingsFields, type PayrollSettingsValues } from "./PayrollSettingsFields";

export const dynamic = "force-dynamic";

const LEGAL_CATEGORIES = ["EI", "SARL", "SAS", "SELARL", "SELAS", "association", "autre"] as const;
const LEGAL_CATEGORY_LABELS: Record<(typeof LEGAL_CATEGORIES)[number], string> = {
  EI: "Entreprise individuelle",
  SARL: "SARL ou EURL",
  SAS: "SAS ou SASU",
  SELARL: "SELARL",
  SELAS: "SELAS",
  association: "Association",
  autre: "Autre forme (SA, SNC, société civile...)",
};

type OrganisationConfigPageProps = { searchParams?: { saved?: string; rubrique?: string } };
type SocialRow = {
  legalCategory: string | null;
  atmpRate: unknown;
  healthPlanMonthlyAmount: unknown;
  healthPlanEmployerRate: unknown;
  companyCreationDate: Date | null;
  payrollDepartment: string | null;
  payrollCommuneCode: string | null;
  payrollHeadcount: unknown;
  mobilityRate: unknown;
  mobilityRateSource: string | null;
  mobilityRateCheckedAt: Date | null;
  mobilityRateDetail: string | null;
  registrySyncedAt: Date | null;
  registrySnapshot: unknown;
  paidLeaveMethod: string | null;
  paidLeaveWorkingDays: unknown;
  ijssSubrogation: boolean | null;
  workedSolidarityDay: boolean | null;
  sickPayRule: unknown;
  workAccidentPayRule: unknown;
  prevoyanceRates: unknown;
  mealVoucherFaceValue: unknown;
  mealVoucherEmployerShare: unknown;
  transportEmployerShare: unknown;
};
type RegistrySnapshot = {
  legalNatureCode?: string | null;
  conventions?: Array<{ idcc: string; title: string | null }>;
  establishmentMatched?: boolean;
  active?: boolean;
};

function asText(value: unknown, scale = 1): string {
  if (value === null || value === undefined || value === "") return "";
  const number = Number(value);
  return Number.isFinite(number) ? String(Math.round(number * scale * 100000) / 100000) : "";
}

const frDate = (date: Date) => date.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
const frNumber = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const formatSiret = (siret: string) => siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4");

function payrollSettingsValues(
  row: SocialRow | undefined,
  automaticHeadcount: number,
  includeMaintenance: boolean,
): PayrollSettingsValues {
  const rates = (row?.prevoyanceRates ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const population = (key: "cadre" | "nonCadre") => ({
    employeeT1: asText(rates[key]?.employeeT1, 100),
    employerT1: asText(rates[key]?.employerT1, 100),
    employeeT2: asText(rates[key]?.employeeT2, 100),
    employerT2: asText(rates[key]?.employerT2, 100),
  });
  const storedRate =
    row?.mobilityRate === null || row?.mobilityRate === undefined ? null : Number(row.mobilityRate);
  const manual = row?.mobilityRateSource === "MANUEL";
  return {
    sickPayRule: includeMaintenance ? validateMaintenanceRule(row?.sickPayRule, "sickPayRule") : undefined,
    workAccidentPayRule: includeMaintenance
      ? validateMaintenanceRule(row?.workAccidentPayRule, "workAccidentPayRule")
      : undefined,
    payrollHeadcount: asText(row?.payrollHeadcount),
    automaticHeadcount: frNumber(automaticHeadcount),
    mobilityRate: manual ? asText(row?.mobilityRate) : "",
    mobilityAutomatic:
      !manual && storedRate !== null && Number.isFinite(storedRate)
        ? {
            rate: frNumber(storedRate),
            detail: row?.mobilityRateDetail ?? null,
            checkedAt: row?.mobilityRateCheckedAt ? frDate(row.mobilityRateCheckedAt) : null,
          }
        : null,
    mobilityCommuneKnown: Boolean(row?.payrollCommuneCode),
    paidLeaveMethod: row?.paidLeaveMethod === "OUVRES" ? "OUVRES" : "OUVRABLES",
    paidLeaveWorkingDays: Array.isArray(row?.paidLeaveWorkingDays) ? (row.paidLeaveWorkingDays as boolean[]) : null,
    ijssSubrogation: row?.ijssSubrogation !== false,
    workedSolidarityDay: row?.workedSolidarityDay === true,
    mealVoucherFaceValue: asText(row?.mealVoucherFaceValue),
    mealVoucherEmployerShare: asText(row?.mealVoucherEmployerShare, 100),
    transportEmployerShare: asText(row?.transportEmployerShare ?? 0.5, 100),
    prevoyance: { cadre: population("cadre"), nonCadre: population("nonCadre") },
  };
}

function readRegistryFlash(): { ok: boolean; message: string } | null {
  const raw = cookies().get("rhpilot-registry-sync")?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as { ok?: unknown; message?: unknown };
    return typeof parsed.message === "string" ? { ok: parsed.ok === true, message: parsed.message } : null;
  } catch {
    return null;
  }
}

export const metadata = { title: "Informations de l’entreprise" };
const base = "/dashboard/configuration/organisation";
const sections = {
  identite: "Identité et adresse",
  convention: "Convention collective",
  conges: "Congés et jours travaillés",
  role: "Ma fonction",
  mutuelle: "Mutuelle",
  avantages: "Transport et titres-restaurant",
  cotisations: "Cotisations de l’établissement",
  arrets: "Arrêts et maintien du salaire",
  prevoyance: "Prévoyance",
} as const;
type Section = keyof typeof sections;
function sectionOf(key?: string) {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(sections, key) ? (key as Section) : null;
}
export default async function OrganisationConfigPage({ searchParams }: OrganisationConfigPageProps) {
  const m = await getCurrentMembership();
  if (!m) redirect("/dashboard");
  const admin = m.accessRole === "ADMIN" || m.accessRole === "OWNER";
  const section = admin ? sectionOf(searchParams?.rubrique) : "role";
  const saved = sectionOf(searchParams?.saved);
  const o = m.organization;
  const role =
    m.functionalRole === "RH"
      ? "Ressources humaines"
      : m.functionalRole === "DIRIGEANT"
        ? "Direction"
        : "À préciser";
  const address = [o.payrollAddress, [o.payrollPostalCode, o.payrollCity].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const snap = o.registrySnapshot as RegistrySnapshot | null;
  const flash = readRegistryFlash();
  const cc =
    admin && o.collectiveAgreementId
      ? await prisma.collectiveAgreement.findUnique({
          where: { id: o.collectiveAgreementId },
          select: { idcc: true, name: true },
        })
      : null;
  const options =
    section === "convention"
      ? await prisma.collectiveAgreement.findMany({
          where: { status: "ACTIVE" },
          select: { id: true, idcc: true, name: true },
          orderBy: { name: "asc" },
        })
      : [];
  let count = 0;
  if (section === "cotisations") {
    const now = new Date(),
      end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 12));
    const employees = await prisma.employee.findMany({
      where: { organizationId: o.id, deletedAt: null },
      select: {
        id: true,
        contractType: true,
        hireDate: true,
        contractEndDate: true,
        payroll_profiles: {
          where: {
            organizationId: o.id,
            effectiveFrom: { lte: end },
            OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: end } }],
          },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
          select: { monthlyHours: true },
        },
      },
    });
    count = countThresholdHeadcount(
      employees.map(({ payroll_profiles, ...p }) => ({
        ...p,
        monthlyHours: payroll_profiles[0]?.monthlyHours == null ? null : Number(payroll_profiles[0].monthlyHours),
      })),
      end,
    );
  }
  function item(key: Section, hint: string) {
    return (
      <Link className="cfgEntry" href={base + "?rubrique=" + key} prefetch={false}>
        <span>
          <b>{sections[key]}</b>
          <small>{hint}</small>
        </span>
        <Icon name="right" />
      </Link>
    );
  }
  const back = section && admin ? base : "/dashboard/configuration";
  return (
    <>
      <PageTop title={admin ? "Mon entreprise" : "Ma fonction"} icon="home">
        <Link className="textAction" href={back}>
          <Icon name="left" />
          {admin && section ? "Retour" : "Configuration"}
        </Link>
      </PageTop>
      <div id="board">
        <div className="office settingsDesk">
          {saved && (admin || saved === "role") ? (
            <p className="cfgNotice" role="status">
              {sections[saved]} · Modifications enregistrées
            </p>
          ) : null}
          {section ? (
            <div className="cfgEditor">
              <div className="officeTitle">
                <h2>{sections[section]}</h2>
              </div>
              <Editor
                key={section}
                section={section}
                back={back}
                version={(section === "role" ? m : o).updatedAt.toISOString()}
              >
                {section === "role" ? (
                  <>
                    <label>
                      Quelle fonction occupez-vous ?
                      <Select name="functionalRole" defaultValue={m.functionalRole ?? ""}>
                        <option value="">Non renseignée</option>
                        <option value="RH">Ressources humaines</option>
                        <option value="DIRIGEANT">Direction</option>
                      </Select>
                    </label>
                    <p>
                      Ce choix aide à attribuer les tâches sans changer vos droits d’accès. Si plusieurs personnes
                      occupent la fonction RH, il faudra choisir qui s’en charge.
                    </p>
                  </>
                ) : section === "identite" ? (
                  <>
                    <p>
                      {o.name} · {o.siret ? "SIRET " + formatSiret(o.siret) : "SIRET non renseigné"}
                    </p>
                    <div className="cfgPair">
                      <label>
                        Forme juridique
                        <Select name="legalCategory" defaultValue={o.legalCategory ?? ""}>
                          <option value="">Non renseignée</option>
                          {LEGAL_CATEGORIES.map((k) => (
                            <option key={k} value={k}>
                              {LEGAL_CATEGORY_LABELS[k]}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label>
                        Date de création
                        <Input
                          type="date"
                          name="companyCreationDate"
                          defaultValue={o.companyCreationDate?.toISOString().slice(0, 10) ?? ""}
                        />
                      </label>
                    </div>
                    <label>
                      Adresse utilisée sur les bulletins
                      <Input name="payrollAddress" defaultValue={o.payrollAddress ?? ""} />
                    </label>
                    <div className="cfgPair">
                      <label>
                        Code postal
                        <Input
                          name="payrollPostalCode"
                          maxLength={5}
                          pattern="[0-9]{5}"
                          inputMode="numeric"
                          defaultValue={o.payrollPostalCode ?? ""}
                        />
                      </label>
                      <label>
                        Commune
                        <Input name="payrollCity" defaultValue={o.payrollCity ?? ""} />
                      </label>
                    </div>
                    <div className="cfgPair">
                      <label>
                        Code du département
                        <Input name="payrollDepartment" defaultValue={o.payrollDepartment ?? ""} placeholder="34" />
                      </label>
                      <label>
                        Code APE
                        <Input
                          name="payrollNafCode"
                          id="payrollNafCode"
                          defaultValue={o.payrollNafCode ?? ""}
                          placeholder="6202A"
                        />
                      </label>
                    </div>
                    {o.payrollCommuneCode || snap?.legalNatureCode ? (
                      <details>
                        <summary>Références Insee</summary>
                        {o.payrollCommuneCode ? <p>Commune · {o.payrollCommuneCode}</p> : null}
                        {snap?.legalNatureCode ? <p>Catégorie juridique · {snap.legalNatureCode}</p> : null}
                      </details>
                    ) : null}
                  </>
                ) : section === "convention" ? (
                  <>
                    {snap?.conventions?.length ? (
                      <p>Identifiants déclarés pour ce SIRET · {snap.conventions.map((c) => c.idcc).join(", ")}</p>
                    ) : null}
                    <CollectiveAgreementFields
                      defaultNaf={o.payrollNafCode ?? ""}
                      agreements={options}
                      defaultIdcc={cc?.idcc ?? ""}
                      defaultName={cc?.name ?? o.conventionCollective ?? ""}
                    />
                    <a
                      href="https://code.travail.gouv.fr/outils/convention-collective/entreprise"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Vérifier la convention de l’entreprise
                    </a>
                  </>
                ) : section === "mutuelle" ? (
                  <>
                    <p>Reprenez les montants de votre contrat de complémentaire santé.</p>
                    <div className="cfgPair">
                      <label>
                        Cotisation mensuelle par salarié (€)
                        <Input
                          name="healthPlanMonthlyAmount"
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          max="10000"
                          step="0.01"
                          defaultValue={asText(o.healthPlanMonthlyAmount)}
                          placeholder="40"
                        />
                      </label>
                      <label>
                        Part payée par l’entreprise (%)
                        <Input
                          name="healthPlanEmployerRate"
                          type="number"
                          inputMode="decimal"
                          min="50"
                          max="100"
                          step="0.01"
                          defaultValue={asText(o.healthPlanEmployerRate)}
                          placeholder="50"
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <PayrollSettingsFields
                    values={payrollSettingsValues(o, count, section === "arrets")}
                    section={section}
                    atmp={asText(o.atmpRate)}
                  />
                )}
              </Editor>
            </div>
          ) : (
            <>
              <div className="officeTitle">
                <h2>{o.name}</h2>
              </div>
              <p className="cfgLead">
                {o.siret ? "SIRET " + formatSiret(o.siret) : "SIRET non renseigné"}
                {o.payrollNafCode ? " · APE " + o.payrollNafCode : ""}
              </p>
              {flash ? (
                <p className={flash.ok ? "cfgNotice" : "cfgWarn"} role="status">
                  {flash.message}
                </p>
              ) : null}
              {snap?.active === false ? (
                <p className="cfgWarn">Le répertoire Sirene indique que cet établissement est fermé.</p>
              ) : null}
              {snap?.establishmentMatched === false ? (
                <p className="cfgWarn">
                  Le SIRET est introuvable. L’adresse affichée est celle du siège. Vérifiez l’adresse utilisée sur
                  vos bulletins.
                </p>
              ) : null}
              <div className="cfgColumns">
                <div>
                  <section className="cfgGroup">
                    <h3>Entreprise</h3>
                    {item("identite", address || "Compléter l’adresse et la forme juridique")}
                    {item(
                      "convention",
                      cc
                        ? cc.name + " · IDCC " + cc.idcc
                        : o.conventionCollective || "Choisir la convention applicable",
                    )}
                    <Link className="cfgEntry" href="/dashboard/configuration/sites">
                      <span>
                        <b>Sites et établissements</b>
                        <small>Rattacher ou transférer des salariés</small>
                      </span>
                      <Icon name="right" />
                    </Link>
                  </section>
                  <section className="cfgGroup">
                    <h3>Vie de l’équipe</h3>
                    {item(
                      "conges",
                      o.paidLeaveMethod === "OUVRES" ? "25 jours ouvrés par an" : "30 jours ouvrables par an",
                    )}
                    {item("avantages", "Transport public et repas")}
                    {item(
                      "mutuelle",
                      o.healthPlanMonthlyAmount
                        ? frNumber(Number(o.healthPlanMonthlyAmount)) + " € par mois et par salarié"
                        : "Montant de la cotisation et part employeur",
                    )}
                  </section>
                </div>
                <div>
                  <section className="cfgGroup">
                    <h3>Paie</h3>
                    {item("cotisations", "Accidents du travail, effectif et mobilité")}
                    {item(
                      "arrets",
                      o.ijssSubrogation ? "L’entreprise reçoit les indemnités" : "Le salarié reçoit les indemnités",
                    )}
                    {item("prevoyance", "Taux du contrat pour les cadres et non-cadres")}
                  </section>
                  <section className="cfgGroup">
                    <h3>Mon compte</h3>
                    {item("role", role)}
                  </section>
                  <details className="cfgRegistry">
                    <summary>Actualiser depuis le SIRET</summary>
                    {o.registrySyncedAt ? <p>Dernière mise à jour le {frDate(o.registrySyncedAt)}.</p> : null}
                    <p>
                      Les données du répertoire Sirene remplaceront les corrections manuelles des informations
                      publiques. Vérifiez le SIRET avant de continuer.
                    </p>
                    <form action={refreshOrganizationFromRegistry}>
                      <button className="cfgBtn" disabled={!o.siret}>
                        Actualiser les informations
                      </button>
                    </form>
                  </details>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
