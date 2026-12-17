import { Icon, PageTop, Face } from "@/components/atelier/Studio";
import { payrollPeriodBlocker } from "@/lib/payroll/bulletin/coverage";
import { monthlyLedger } from "@/lib/payroll/monthly-ledger";
import { PayrollWorkspace } from "./PayrollWorkspace";
import { redirect } from "next/navigation";
import { dateKey } from "@/lib/pilotPlanning";
import Link from "next/link";
import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";

import PayrollReopenInlineButton from "./PayrollReopenInlineButton";
import { DemoPayrollSetupButton } from "./DemoPayrollSetupButton";
import { getPayrollMemberships } from "@/lib/payrollAccess";

export const metadata = { title: "Paie" };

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
const PAYROLL_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Saisie",
  CALCULATED: "À valider",
  REVIEW: "À valider",
  VALIDATED: "À valider",
  LOCKED: "Clôturé",
};

async function createPayrollPeriod(formData: FormData) {
  "use server";
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) throw new Error("Organisation introuvable.");
  if (membership.accessRole !== "OWNER")
    throw new Error("Le module Paie est actuellement réservé à l'aperçu propriétaire.");

  const year = Number(formData.get("year"));
  const month = Number(formData.get("month"));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Année de paie invalide.");
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("Mois de paie invalide.");

  const period = await prisma.payrollPeriod.upsert({
    where: { organizationId_year_month: { organizationId: membership.organizationId, year, month } },
    create: { id: crypto.randomUUID(), organizationId: membership.organizationId, year, month, status: "DRAFT" },
    update: {},
  });

  revalidatePath("/dashboard/payroll");
  redirect("/dashboard/payroll?periode=" + period.id);
}

async function savePayrollProfile(formData: FormData) {
  "use server";
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) throw new Error("Organisation introuvable.");
  if (membership.accessRole !== "OWNER")
    throw new Error("Le module Paie est actuellement réservé à l'aperçu propriétaire.");

  const employeeId = String(formData.get("employeeId") || "");
  const salaryEuros = Number(formData.get("salaryEuros"));
  const monthlyHours = Number(formData.get("monthlyHours") || "151.67");
  if (!employeeId || !Number.isFinite(salaryEuros) || salaryEuros < 0) throw new Error("Salaire mensuel invalide.");
  if (!Number.isFinite(monthlyHours) || monthlyHours <= 0) throw new Error("Nombre d'heures mensuelles invalide.");

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, organizationId: membership.organizationId, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Salarié introuvable dans votre organisation.");

  const effectiveFrom = new Date();
  effectiveFrom.setHours(0, 0, 0, 0);
  await prisma.payrollProfile.updateMany({
    where: {
      organizationId: membership.organizationId,
      employeeId: employee.id,
      effectiveUntil: null,
      effectiveFrom: { lt: effectiveFrom },
    },
    data: { effectiveUntil: effectiveFrom, updatedAt: new Date() },
  });
  await prisma.payrollProfile.upsert({
    where: {
      organizationId_employeeId_effectiveFrom: {
        organizationId: membership.organizationId,
        employeeId: employee.id,
        effectiveFrom,
      },
    },
    create: {
      id: crypto.randomUUID(),
      organizationId: membership.organizationId,
      employeeId: employee.id,
      payFrequency: "MONTHLY",
      currency: "EUR",
      baseSalaryCents: Math.round(salaryEuros * 100),
      monthlyHours,
      effectiveFrom,
    },
    update: { baseSalaryCents: Math.round(salaryEuros * 100), monthlyHours, updatedAt: new Date() },
  });
  revalidatePath("/dashboard/payroll");
}

function formatEuros(cents: number | null) {
  if (cents === null) return "Non renseigné";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(
    cents / 100,
  );
}

export default async function PayrollPage({ searchParams }: { searchParams: { vue?: string; periode?: string } }) {
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) return null;

  const [periods, employees, profileRows] = await Promise.all([
    prisma.payrollPeriod.findMany({
      where: { organizationId: membership.organizationId },
      select: { id: true, year: true, month: true, status: true },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    }),
    prisma.employee.findMany({
      where: { organizationId: membership.organizationId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, position: true, isDemoData: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.payrollProfile.findMany({
      where: {
        organizationId: membership.organizationId,
        effectiveFrom: { lte: new Date() },
        OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: new Date() } }],
      },
      select: { employeeId: true, baseSalaryCents: true, monthlyHours: true, effectiveFrom: true },
      orderBy: [{ employeeId: "asc" }, { effectiveFrom: "desc" }],
    }),
  ]);

  const profileByEmployee = new Map<string, (typeof profileRows)[number]>();
  for (const profile of profileRows)
    if (!profileByEmployee.has(profile.employeeId)) profileByEmployee.set(profile.employeeId, profile);
  const configuredCount = employees.filter((employee) => profileByEmployee.has(employee.id)).length;
  const demoOnly = employees.length > 0 && employees.every((employee) => employee.isDemoData);
  const demoEmployees = employees.filter((employee) => employee.isDemoData);
  const realEmployees = employees.filter((employee) => !employee.isDemoData);
  const now = dateKey(new Date());
  const currentBlocker = payrollPeriodBlocker({ year: Number(now.slice(0, 4)), month: Number(now.slice(5, 7)) });
  const owner = membership.accessRole === "OWNER",
    profiles = searchParams.vue === "profils";
  const activePeriod = periods.find((p) => p.id === searchParams.periode) ?? periods.find((p) => p.status !== "LOCKED");
  if (activePeriod && !profiles && searchParams.vue !== "mois") {
    const ledger = await monthlyLedger(prisma, membership.organizationId, activePeriod);
    return (
      <PayrollWorkspace
        key={activePeriod.id}
        ledger={ledger}
        calculationBlocker={payrollPeriodBlocker(activePeriod)}
        month={MONTHS[ledger.period.month - 1]}
        initial={searchParams.vue}
        missing={ledger.people.filter((p) => p.partTime === null).length}
      />
    );
  }
  return (
    <>
      <PageTop title="Variables de paie" icon="file">
        {activePeriod ? (
          <Link className="textAction" href={"/dashboard/payroll?periode=" + activePeriod.id}>
            <Icon name="left" />
            Retour au mois
          </Link>
        ) : null}
        <Link className="textAction" href="/dashboard/payroll/dsn">
          Espace DSN
        </Link>
      </PageTop>
      <div id="board">
        <div className="office payroll">
          <div className="officeTitle">
            <h2>{profiles ? "Profils de paie" : "Les mois de paie"}</h2>
          </div>
          <div className="tabs sixTabs studioScroll">
            <Link
              href="/dashboard/payroll?vue=mois"
              aria-current={!profiles ? "page" : undefined}
              className="studioTab"
            >
              Mois
            </Link>
            <Link
              href="/dashboard/payroll?vue=profils"
              aria-current={profiles ? "page" : undefined}
              className="studioTab"
            >
              Profils · {configuredCount}/{employees.length}
            </Link>
          </div>
          {!profiles ? (
            <>
              {!employees.length ? (
                <p className="quiet">
                  Commencez par créer une fiche salarié.{" "}
                  <Link className="textAction" href="/dashboard/employees/new">
                    Ajouter un salarié <Icon name="arrow" />
                  </Link>
                </p>
              ) : null}
              {owner && employees.length ? (
                <details className="studioSetup payOpen" open={!activePeriod}>
                  <summary>
                    <Icon name="plus" />
                    Ouvrir un mois
                  </summary>
                  <form action={createPayrollPeriod} className="payOpenForm">
                    <label>
                      Mois
                      <select name="month" defaultValue={String(Number(now.slice(5, 7)))}>
                        {MONTHS.map((label, i) => (
                          <option key={i} value={i + 1}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Année
                      <input type="number" name="year" required defaultValue={now.slice(0, 4)} min="2000" max="2100" />
                    </label>
                    <button className="add" type="submit">
                      Ouvrir le mois <Icon name="arrow" />
                    </button>
                  </form>
                </details>
              ) : !owner && !periods.length ? (
                <p className="quiet">Le propriétaire de l’entreprise peut ouvrir le premier mois de paie.</p>
              ) : null}
              <div className="monthHistory">
                {periods.map((p) => (
                  <div key={p.id} className="monthRow">
                    <Link href={"/dashboard/payroll?periode=" + p.id}>
                      <Icon name="calendar" />
                      <b>
                        {MONTHS[p.month - 1]} {p.year}
                      </b>
                      <span>{p.status === "DRAFT" && payrollPeriodBlocker(p) ? "Variables uniquement" : PAYROLL_STATUS_LABELS[p.status] ?? p.status}</span>
                      <Icon name="right" />
                    </Link>
                    {p.status === "LOCKED" ? <PayrollReopenInlineButton periodId={p.id} /> : null}
                  </div>
                ))}
              </div>
              <div className="studioNative">
                {demoOnly ? (
                  <section className="mt-5 flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-subtle/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="max-w-2xl">
                      <p className="text-sm font-medium text-ink">Entreprise de démonstration</p>
                      <p className="mt-1 text-xs leading-5 text-ink-faint">
                        {currentBlocker
                          ? `${currentBlocker} Vos exemples restent disponibles. La remise à zéro est désactivée pour préserver les anciens mois.`
                          : "Les salaires, les cumuls et les organismes sont fictifs. Essayez le calcul et la clôture du mois. Ne déposez aucun fichier de démonstration sur net-entreprises."}
                      </p>
                    </div>
                    {!currentBlocker && <DemoPayrollSetupButton hasPayroll={periods.length > 0} />}
                  </section>
                ) : demoEmployees.length > 0 ? (
                  <section className="mt-5 rounded-xl border border-surface-border bg-surface-subtle/40 px-5 py-4">
                    <p className="text-sm font-medium text-ink">Paie de démonstration indisponible</p>
                    <p className="mt-1 max-w-3xl text-xs leading-5 text-ink-faint">
                      Votre organisation mélange des salariés fictifs et des salariés réels (
                      {realEmployees.map((employee) => `${employee.firstName} ${employee.lastName}`.trim()).join(", ")}
                      ). Pour essayer la paie avec les salariés fictifs, archivez les salariés réels ; pour démarrer
                      votre vraie paie, archivez plutôt les salariés fictifs.
                    </p>
                  </section>
                ) : null}
              </div>
            </>
          ) : (
            <div className="profileList">
              {employees.map((person) => {
                const profile = profileByEmployee.get(person.id);
                return (
                  <details className="payProfile" key={person.id}>
                    <summary>
                      <Face id={person.id} size={38} />
                      <b>
                        {person.firstName} {person.lastName}
                      </b>
                      <span>
                        {profile
                          ? formatEuros(profile.baseSalaryCents) +
                            " · " +
                            Number(profile.monthlyHours).toLocaleString("fr-FR") +
                            " h"
                          : "À compléter"}
                      </span>
                      <Icon name="down" />
                    </summary>
                    <div>
                      <Link href={"/dashboard/employees/" + person.id + "?onglet=paie"} className="textAction">
                        Ouvrir le dossier de paie <Icon name="arrow" />
                      </Link>
                      {owner ? (
                        <form action={savePayrollProfile} className="payOpenForm">
                          <input type="hidden" name="employeeId" value={person.id} />
                          <label>
                            Brut mensuel (€)
                            <input
                              type="number"
                              required
                              name="salaryEuros"
                              min="0"
                              step="0.01"
                              defaultValue={profile?.baseSalaryCents != null ? profile.baseSalaryCents / 100 : ""}
                            />
                          </label>
                          <label>
                            Heures mensuelles
                            <input
                              type="number"
                              required
                              name="monthlyHours"
                              min="1"
                              step="0.01"
                              defaultValue={profile?.monthlyHours ? Number(profile.monthlyHours) : 151.67}
                            />
                          </label>
                          <button className="add" type="submit">
                            Enregistrer à partir d’aujourd’hui
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </details>
                );
              })}
              {!employees.length ? (
                <Link className="textAction" href="/dashboard/employees/new">
                  Ajouter un salarié <Icon name="arrow" />
                </Link>
              ) : null}
            </div>
          )}
          <div className="monthlyLinks">
            <span>Accès anticipé · Vérifiez les bulletins avant diffusion.</span>
          </div>
        </div>
      </div>
    </>
  );
}
