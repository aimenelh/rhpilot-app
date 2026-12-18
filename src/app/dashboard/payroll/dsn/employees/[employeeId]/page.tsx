import { PageTop, Icon } from "@/components/atelier/Studio";
import "../../dsn.css";
import { DSN_YEARS, dsnNormForMonth } from "@/lib/payroll/dsn-norm";
import DsnComplementaryForm from "../../DsnComplementaryForm";
import { normalizeDsnComplementaryAffiliations } from "@/lib/payroll/dsn-complementary-affiliations";
import Link from "next/link";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import DsnEmployeeForm, { type DsnEmployeeFormInitial } from "../../DsnEmployeeForm";
import { getPayrollMembership } from "@/lib/payrollAccess";

type DsnProfileRow = {
  complementaryAffiliations: unknown;
  nirCiphertext: string;
  birthDate: Date;
  birthPlace: string;
  birthDepartment: string;
  birthCountryCode: string | null;
  euClassificationCode: string | null;
  addressLine: string;
  postalCode: string;
  city: string;
  countryCode: string | null;
  contractNumber: string;
  contractNatureCode: string;
  publicPolicyCode: string;
  fixedTermReasonCode: string | null;
  pcsEsecCode: string;
  conventionalStatusCode: string;
  retirementStatusCode: string;
  workUnitCode: string;
  referenceWorkQuota: unknown;
  contractWorkQuota: unknown;
  workModalityCode: string;
  baseSchemeSupplementCode: string | null;
  sicknessRegimeCode: string;
  workLocationId: string | null;
  oldAgeRegimeCode: string;
  foreignWorkerCode: string | null;
  employmentStatusCode: string | null;
  multipleJobsCode: string | null;
  multipleEmployersCode: string | null;
  workAccidentRegimeCode: string | null;
  workAccidentRiskCode: string | null;
  preparedDiplomaLevel: string | null;
};

function dateInput(date: Date | null | undefined): string {
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "";
}

export default async function DsnEmployeeSetupPage({ params, searchParams }: { params: { employeeId: string }; searchParams: { annee?: string } }) {
  const year = DSN_YEARS.find((item) => String(item) === searchParams.annee);
  const membership = await getPayrollMembership();
  if (!membership) return null;
  if (!["OWNER", "ADMIN"].includes(membership.accessRole))
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-surface-border bg-white p-6">
        <h1 className="text-xl font-semibold text-ink">Configuration DSN</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Seuls les administrateurs peuvent consulter et modifier les données déclaratives DSN.
        </p>
      </div>
    );

  const employee = await prisma.employee.findFirst({
    where: { id: params.employeeId, organizationId: membership.organizationId },
    select: { id: true, firstName: true, lastName: true, position: true, contractType: true },
  });
  if (!employee) notFound();

  const [rows, payrollProfile, organization] = await Promise.all([
    prisma.$queryRaw<DsnProfileRow[]>`
      SELECT "nirCiphertext", "birthDate", "birthPlace", "birthDepartment", "birthCountryCode", "euClassificationCode",
             "addressLine", "postalCode", "city", "countryCode", "contractNumber", "contractNatureCode", "fixedTermReasonCode", "publicPolicyCode", "pcsEsecCode",
             "conventionalStatusCode", "retirementStatusCode", "workUnitCode", "referenceWorkQuota", "contractWorkQuota", "workModalityCode",
             "baseSchemeSupplementCode", "sicknessRegimeCode", "workLocationId", "oldAgeRegimeCode", "foreignWorkerCode", "employmentStatusCode",
             "multipleJobsCode", "multipleEmployersCode", "workAccidentRegimeCode", "workAccidentRiskCode", "complementaryAffiliations", "preparedDiplomaLevel"
      FROM "dsn_employee_profiles"
      WHERE "organizationId" = ${membership.organizationId} AND "employeeId" = ${employee.id}
      LIMIT 1
    `,
    prisma.payrollProfile.findFirst({
      where: { organizationId: membership.organizationId, employeeId: employee.id },
      select: { monthlyHours: true, employeeAddress: true },
      orderBy: { effectiveFrom: "desc" },
    }),
    prisma.organization.findUnique({ where: { id: membership.organizationId }, select: { siret: true } }),
  ]);
  const row = rows[0];
  const complementary = normalizeDsnComplementaryAffiliations(row?.complementaryAffiliations);
  const safeContractNature = employee.contractType === "CDI" ? "01" : employee.contractType ? "02" : "";
  const safePublicPolicy =
    employee.contractType === "CDI" || employee.contractType === "CDD"
      ? "99"
      : employee.contractType === "PROFESSIONNALISATION"
        ? "61"
        : "";
  const monthlyHours = payrollProfile?.monthlyHours ? String(payrollProfile.monthlyHours) : "";
  const initial: DsnEmployeeFormInitial = {
    hasNir: Boolean(row?.nirCiphertext),
    birthDate: dateInput(row?.birthDate),
    birthPlace: row?.birthPlace ?? "",
    birthDepartment: row?.birthDepartment ?? "",
    birthCountryCode: row?.birthCountryCode ?? "FR",
    euClassificationCode: row?.euClassificationCode ?? "01",
    addressLine: row?.addressLine ?? payrollProfile?.employeeAddress ?? "",
    postalCode: row?.postalCode ?? "",
    city: row?.city ?? "",
    countryCode: row?.countryCode ?? "",
    contractNumber: row?.contractNumber ?? "",
    contractNatureCode: row?.contractNatureCode ?? safeContractNature,
    publicPolicyCode: row?.publicPolicyCode ?? safePublicPolicy,
    pcsEsecCode: row?.pcsEsecCode ?? "",
    fixedTermReasonCode: row?.fixedTermReasonCode ?? "",
    conventionalStatusCode: row?.conventionalStatusCode ?? "",
    retirementStatusCode: row?.retirementStatusCode ?? "",
    workUnitCode: row?.workUnitCode ?? (monthlyHours ? "10" : ""),
    referenceWorkQuota: row?.referenceWorkQuota != null ? String(row.referenceWorkQuota) : monthlyHours,
    contractWorkQuota: row?.contractWorkQuota != null ? String(row.contractWorkQuota) : monthlyHours,
    workModalityCode: row?.workModalityCode ?? "",
    baseSchemeSupplementCode: row?.baseSchemeSupplementCode ?? "99",
    sicknessRegimeCode: row?.sicknessRegimeCode ?? "200",
    workLocationId: row?.workLocationId ?? organization?.siret ?? "",
    oldAgeRegimeCode: row?.oldAgeRegimeCode ?? "200",
    foreignWorkerCode: row?.foreignWorkerCode ?? "99",
    employmentStatusCode: row?.employmentStatusCode ?? "99",
    multipleJobsCode: row?.multipleJobsCode ?? "01",
    multipleEmployersCode: row?.multipleEmployersCode ?? "01",
    workAccidentRegimeCode: row?.workAccidentRegimeCode ?? "200",
    workAccidentRiskCode: row?.workAccidentRiskCode ?? "",
    preparedDiplomaLevel: row?.preparedDiplomaLevel ?? "",
  };

  return (
    <>
      <PageTop title="Profil DSN" icon="file">
        <Link className="textAction" href={year ? `/dashboard/payroll/dsn?annee=${year}#salaries` : "/dashboard/payroll/dsn#salaries"}>
          <Icon name="left" />
          Salariés
        </Link>
      </PageTop>
      <div id="board">
        <div className="office dsnOffice dsnProfile">
          <div className="officeTitle">
            <h2>
              {employee.firstName} <em>{employee.lastName}</em>
            </h2>
          </div>
          <p>
            {employee.position || "Poste non renseigné"} · {employee.contractType || "Contrat non renseigné"}{year ? " · " + dsnNormForMonth(year) : ""}
          </p>
          <nav className="dsnTabs" aria-label="Rubriques du profil">
            <a href="#identite">Identité</a>
            <a href="#contrat">Contrat</a>
            <a href="#affiliations">Affiliations</a>
          </nav>
          <p className="dsnCaution">
            Confirmez les codes NEODeS avant l’export. Les valeurs proposées correspondent au régime général du secteur
            privé.
          </p>
          <DsnEmployeeForm employeeId={employee.id} initial={initial} />
          <section id="affiliations">
            {row ? (
              <DsnComplementaryForm employeeId={employee.id} initial={complementary} />
            ) : (
              <p>Enregistrez le profil DSN pour configurer les affiliations complémentaires.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
