import { PageTop, Icon } from "@/components/atelier/Studio";
import { DsnWorkspace, DsnPeople } from "./DsnWorkspace";
import { paletteFor } from "@/lib/presence";
import "./dsn.css";
export const metadata = { title: "DSN d’essai" };
import Link from "next/link";

import { DSN_YEARS, dsnDeclaresApeCodes, dsnNormForMonth, dsnNormForEventFile, selectDsnYear } from "@/lib/payroll/dsn-norm";
import { dsnFileDay, dsnMonthBlocker } from "@/lib/payroll/dsn-period";
import { ENGINE_FIRST_SUPPORTED_DAY } from "@/lib/payroll/bulletin/params";
import { prisma } from "@/lib/prisma";
import DsnOrganizationForm from "./DsnOrganizationForm";
import DsnExportButton from "./DsnExportButton";
import DsnWorkEventButton from "./DsnWorkEventButton";
import { getPayrollMembership } from "@/lib/payrollAccess";

type OrganizationSettingsRow = {
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  declaredContactType: string | null;
  enterpriseApenCode: string | null;
  urssafSiret: string | null;
  retirementSiret: string | null;
  paymentBic: string | null;
  paymentAccountConfigured: boolean;
  subrogationBic: string | null;
  subrogationAccountConfigured: boolean;
  sepaMandatesConfirmed: boolean;
};

type EmployeeDsnStatusRow = { employeeId: string };

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export default async function DsnPreparationPage({ searchParams }: { searchParams: { annee?: string | string[] } }) {
  const membership = await getPayrollMembership();
  if (!membership) return null;
  if (!["OWNER", "ADMIN"].includes(membership.accessRole)) {
    return null;
  }

  const fileDay = dsnFileDay();
  const eventNorm = DSN_YEARS.includes(fileDay.getUTCFullYear()) ? dsnNormForEventFile(fileDay) : null;
  const [settingsRows, employees, dsnStatusRows, allLockedPeriods, archives, stoppages, workEvents] = await Promise.all([
    prisma.$queryRaw<OrganizationSettingsRow[]>`
      SELECT "contactName", "contactEmail", "contactPhone", "declaredContactType", "enterpriseApenCode", "urssafSiret", "retirementSiret", "paymentBic", ("paymentIbanCiphertext" IS NOT NULL) AS "paymentAccountConfigured", "subrogationBic", ("subrogationIbanCiphertext" IS NOT NULL) AS "subrogationAccountConfigured", "sepaMandatesConfirmed"
      FROM "dsn_organization_settings"
      WHERE "organizationId" = ${membership.organizationId}
      LIMIT 1
    `,
    prisma.employee.findMany({
      where: { organizationId: membership.organizationId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, position: true, contractType: true, isDemoData: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.$queryRaw<
      EmployeeDsnStatusRow[]
    >`SELECT "employeeId" FROM "dsn_employee_profiles" WHERE "organizationId" = ${membership.organizationId}`,
    prisma.payrollPeriod.findMany({
      where: { organizationId: membership.organizationId, status: "LOCKED", year: { in: [...DSN_YEARS] } },
      select: { id: true, year: true, month: true, paymentDate: true },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    }),
    prisma.dsn_declarations.findMany({
      where: { organizationId: membership.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        payrollPeriodId: true,
        normVersion: true,
        warnings: true,
        payroll_periods: { select: { month: true, year: true } },
        version: true,
        fileName: true,
        sha256: true,
        employeeCount: true,
        createdAt: true,
      },
    }),
    prisma.absence.findMany({
      where: {
        organizationId: membership.organizationId,
        status: "VALIDATED",
        type: { in: ["SICK_LEAVE", "WORK_ACCIDENT", "MATERNITY", "PATERNITY"] },
        startDate: { lte: fileDay },
        endDate: { gte: new Date(ENGINE_FIRST_SUPPORTED_DAY + "T00:00:00Z") },
        employee: { deletedAt: null },
      },
      orderBy: [{ startDate: "desc" }, { id: "asc" }],
      take: 50,
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        lastWorkedDate: true,
        returnDate: true,
        returnReasonCode: true,
        employee: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.dsn_work_events.findMany({
      where: { organizationId: membership.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        absenceId: true,
        nature: true,
        normVersion: true,
        version: true,
        declarationOrder: true,
        fileName: true,
        sha256: true,
        warnings: true,
        createdAt: true,
      },
    }),
  ]);

  const year = selectDsnYear(searchParams.annee, allLockedPeriods[0]?.year, fileDay.getUTCFullYear());
  const norm = dsnNormForMonth(year);
  const needsApe = dsnDeclaresApeCodes(norm);
  const lockedPeriods = allLockedPeriods.filter((period) => period.year === year).map((period) => ({
    ...period,
    reason: dsnMonthBlocker(period) ?? (!period.paymentDate ? "Renseignez la date de paiement avant l’export." : null),
  }));
  const settings = settingsRows[0];
  const demoOnly = employees.length > 0 && employees.every((employee) => employee.isDemoData);
  const configuredIds = new Set(dsnStatusRows.map((row) => row.employeeId));
  const configuredCount = employees.filter((employee) => configuredIds.has(employee.id)).length;
  const missingOrganization = [
    [
      settings?.contactName && settings.contactEmail && settings.contactPhone && settings.declaredContactType,
      "contact DSN",
    ],
    [!needsApe || settings?.enterpriseApenCode, "code APEN de l'entreprise"],
    [settings?.urssafSiret, "SIRET de l'Urssaf"],
    [settings?.retirementSiret, "SIRET de la caisse de retraite"],
    [settings?.paymentAccountConfigured && settings.paymentBic, "compte de prélèvement"],
    [settings?.sepaMandatesConfirmed, "confirmation des mandats SEPA"],
  ]
    .filter(([ok]) => !ok)
    .map(([, label]) => label as string);
  const organizationReady = missingOrganization.length === 0;
  const sortedEmployees = [...employees].sort(
    (left, right) => Number(configuredIds.has(left.id)) - Number(configuredIds.has(right.id)),
  );
  const missingProfiles = employees.length - configuredCount;

  const when = (date: Date) => date.toLocaleDateString("fr-FR", { timeZone: "UTC" });
  const stamp = (date: Date) =>
    date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
  return (
    <>
      <PageTop title="Déclaration sociale nominative" icon="file">
        <Link className="textAction dsnBack" href="/dashboard/payroll">
          <Icon name="left" />
          Paie
        </Link>
      </PageTop>
      <DsnWorkspace
        demo={demoOnly}
        year={year}
        norm={norm}
        organizationReady={organizationReady}
        missing={missingProfiles}
        total={employees.length}
        months={lockedPeriods.length}
        monthReady={lockedPeriods.some((period) => !period.reason)}
        sections={{
          entreprise: (
            <>
              <div className="dsnHeadline">
                <h3>Informations de l’entreprise</h3>
                <a className="textAction" href="#salaries">
                  Profils salariés <Icon name="arrow" />
                </a>
              </div>
              {organizationReady ? (
                <p>Les informations de l’entreprise sont renseignées. Vérifiez-les en cas de changement.</p>
              ) : (
                <p>Retrouvez les références manquantes sur vos notifications d’affiliation.</p>
              )}
              {!organizationReady ? (
                <ul className="dsnMissing">
                  {missingOrganization.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              ) : null}
              <details className="dsnOrg" open={!organizationReady}>
                <summary>
                  {organizationReady ? "Modifier les informations" : "Renseigner les informations"}
                  <Icon name="down" />
                </summary>
                <DsnOrganizationForm
                  key={year}
                  year={year}
                  initial={{
                    contactName: settings?.contactName ?? "",
                    contactEmail: settings?.contactEmail ?? "",
                    contactPhone: settings?.contactPhone ?? "",
                    declaredContactType: settings?.declaredContactType ?? "",
                    enterpriseApenCode: settings?.enterpriseApenCode ?? "",
                    urssafSiret: settings?.urssafSiret ?? "",
                    retirementSiret: settings?.retirementSiret ?? "",
                    paymentBic: settings?.paymentBic ?? "",
                    paymentAccountConfigured: settings?.paymentAccountConfigured ?? false,
                    subrogationBic: settings?.subrogationBic ?? "",
                    subrogationAccountConfigured: settings?.subrogationAccountConfigured ?? false,
                    sepaMandatesConfirmed: settings?.sepaMandatesConfirmed ?? false,
                  }}
                />
              </details>
            </>
          ),
          salaries: (
            <>
              <div className="dsnHeadline">
                <h3>Profils des salariés</h3>
                <a className="textAction" href="#mois">
                  Mois clôturés <Icon name="arrow" />
                </a>
              </div>
              <p>Vérifiez l’identité, l’adresse et les codes du contrat. Ces informations servent à la déclaration.</p>
              <DsnPeople
                year={year}
                people={sortedEmployees.map((e) => ({
                  id: e.id,
                  name: e.firstName + " " + e.lastName,
                  position: [e.position, e.contractType].filter(Boolean).join(" · ") || "Poste non renseigné",
                  configured: configuredIds.has(e.id),
                }))}
              />
            </>
          ),
          mois: (
            <>
              <div className="dsnHeadline">
                <h3>Fichiers mensuels</h3>
                <Link className="textAction" href="/dashboard/payroll?vue=mois">
                  Voir la paie <Icon name="arrow" />
                </Link>
              </div>
              <nav className="dsnYears" aria-label="Année du mois de paie">
                {DSN_YEARS.map((y) => (
                  <Link key={y} href={`/dashboard/payroll/dsn?annee=${y}#mois`} scroll={false}
                    aria-current={y === year ? "page" : undefined}>
                    {y}<span>{dsnNormForMonth(y)}</span>
                  </Link>
                ))}
              </nav>
              {!lockedPeriods.length ? (
                <p className="dsnPeriodInfo">
                  {dsnMonthBlocker({ year, month: 1 }) ??
                    `Clôturez un mois de paie de ${year} pour préparer le premier fichier d’essai.`}
                </p>
              ) : (
                <p>Le mois de travail détermine la norme, même si le salaire est versé l’année suivante.</p>
              )}
              {lockedPeriods.map((period) => {
                const n = archives.filter((a) => a.payrollPeriodId === period.id).length;
                const { reason } = period;
                return (
                  <div className="dsnLine" key={period.id}>
                    <span>
                      <b>
                        {MONTHS[period.month - 1]} {period.year}
                      </b>
                      <small>
                        {period.paymentDate
                          ? "Paiement le " + when(period.paymentDate)
                          : "Date de paiement à renseigner"}
                        {n ? " · " + n + " fichier" + (n > 1 ? "s" : "") : ""}
                      </small>
                      {reason ? <small className="dsnPending">{reason}</small> : null}
                    </span>
                    {reason ? (
                      <Link className="textAction" href={`/dashboard/payroll/${period.id}?tab=bulletins`}>
                        Ouvrir le mois <Icon name="arrow" />
                      </Link>
                    ) : <DsnExportButton periodId={period.id} />}
                  </div>
                );
              })}
              {!demoOnly ? (
                <details id="depot">
                  <summary>
                    Comment vérifier le fichier d’essai ? <Icon name="down" />
                  </summary>
                  <ol>
                    <li>Connectez-vous à votre compte habituel sur net-entreprises.fr.</li>
                    <li>Choisissez le dépôt en mode essai et sélectionnez le fichier téléchargé sans le modifier.</li>
                    <li>Consultez le bilan dans le tableau de bord DSN et vérifiez les éventuelles anomalies.</li>
                    <li>
                      Comparez les bruts, les cotisations et le prélèvement à la source avec votre déclaration
                      habituelle.
                    </li>
                  </ol>
                </details>
              ) : null}
            </>
          ),
          signalements: (
            <>
              <div className="dsnHeadline">
                <h3>Arrêts et reprises</h3>
                <Link href="/dashboard/absences?vue=registre" className="textAction">
                  Registre <Icon name="arrow" />
                </Link>
              </div>
              <p>{eventNorm
                ? `Les signalements d’essai suivent la norme du jour de création du fichier (${eventNorm}), quelle que soit l’année de l’arrêt.`
                : "La norme des nouveaux signalements n’est pas encore disponible."}</p>
              {!stoppages.length ? <p className="quiet">Aucun arrêt validé.</p> : null}
              {stoppages.map((a) => (
                <div key={a.id} className="dsnLine">
                  <span>
                    <Link href={"/dashboard/absences?demande=" + a.id}>
                      <b>
                        {a.employee.firstName} {a.employee.lastName}
                      </b>
                    </Link>
                    <small>
                      {paletteFor(a.type).label} · {when(a.startDate)} – {when(a.endDate)}
                    </small>
                    {!a.lastWorkedDate ? (
                      <Link href={"/dashboard/absences?demande=" + a.id} className="textAction">
                        Renseigner le dernier jour travaillé <Icon name="arrow" />
                      </Link>
                    ) : null}
                  </span>
                  {eventNorm ? <DsnWorkEventButton
                    absenceId={a.id}
                    anticipatedRecovery={Boolean(
                      a.returnDate && a.returnDate <= a.endDate && a.returnDate <= fileDay,
                    )}
                  /> : null}
                </div>
              ))}
            </>
          ),
          historique: (
            <>
              <div className="dsnHeadline">
                <h3>Fichiers d’essai</h3>
              </div>
              <p>RH Pilot conserve les versions chiffrées. Aucun de ces fichiers n’a été déposé par RH Pilot.</p>
              {!archives.length && !workEvents.length ? <p className="quiet">Aucun fichier archivé.</p> : null}
              {[
                ...archives.map((a) => ({
                  id: "m" + a.id,
                  date: a.createdAt,
                  file: a.fileName,
                  label: MONTHS[a.payroll_periods.month - 1] + " " + a.payroll_periods.year + " · " + a.normVersion + " · " + a.employeeCount + " salarié" + (a.employeeCount === 1 ? "" : "s"),
                  version: a.version,
                  hash: a.sha256,
                  warnings: Array.isArray(a.warnings) ? a.warnings.filter((w): w is string => typeof w === "string") : [],
                  url: `/api/payroll/periods/${a.payrollPeriodId}/dsn?mode=test&archiveId=${a.id}`,
                })),
                ...workEvents.map((a) => ({
                  id: "e" + a.id,
                  date: a.createdAt,
                  file: a.fileName,
                  label:
                    a.normVersion + " · " + (a.nature === "04" ? "Arrêt" : "Reprise anticipée") + " · ordre " + a.declarationOrder.toString(),
                  version: a.version,
                  hash: a.sha256,
                  warnings: Array.isArray(a.warnings)
                    ? a.warnings.filter((w): w is string => typeof w === "string")
                    : [],
                  url: `/api/payroll/absences/${a.absenceId}/dsn?mode=test&archiveId=${a.id}`,
                })),
              ]
                .sort((a, b) => +b.date - +a.date)
                .map((a) => (
                  <div key={a.id} className="dsnLine archive">
                    <div>
                      <b>{a.file}</b>
                      <small>
                        {stamp(a.date)} · {a.label} · version {a.version}
                      </small>
                      {a.warnings.length > 0 && (
                        <details>
                          <summary>Points à vérifier ({a.warnings.length}) <Icon name="down" /></summary>
                          {a.warnings.map((w, i) => <p key={i}>{w}</p>)}
                        </details>
                      )}
                      <details>
                        <summary>
                          Empreinte SHA-256 <Icon name="down" />
                        </summary>
                        <code>{a.hash}</code>
                      </details>
                    </div>
                    <a className="textAction" href={a.url}>
                      <Icon name="download" />
                      Télécharger
                    </a>
                  </div>
                ))}
            </>
          ),
        }}
      />
    </>
  );
}
