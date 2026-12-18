import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { getPayrollMembership } from "@/lib/payrollAccess";
import { prisma } from "@/lib/prisma";
import { dateKey } from "@/lib/pilotPlanning";
import { monthKey } from "@/lib/cabinet/format";
import { sheet } from "@/lib/cabinet/worksheet";
import { roster, balancesFor } from "@/lib/cabinet/register";
import { cabinetAvailable } from "@/lib/cabinet/availability";
import { Balances, MonthlyFile } from "./Workspace";
import "./cabinet.css";

export const metadata = { title: "Mon cabinet" };
export const dynamic = "force-dynamic";
export default async function CabinetPage({
  searchParams: q,
}: {
  searchParams: { vue?: string; mois?: string; salarie?: string };
}) {
  const member = await getCurrentMembership();
  if (!member || !isOrganizationAdmin(member)) redirect("/dashboard");
  const { organizationId, userId } = member;
  const today = dateKey(new Date()),
    month = monthKey(q.mois) ? q.mois : today.slice(0, 7);
  const payroll = (await getPayrollMembership())?.organizationId === organizationId;
  const ready = await cabinetAvailable();
  const people = ready ? await roster(prisma, organizationId) : [];
  const linked = people.filter((p) => p.reference).length;
  const balances =
    q.vue === "soldes" || (q.vue !== "mois" && q.vue !== "historique" && people.length > 0 && !linked);
  const history = q.vue === "historique";
  const route = (tab: string, m = month) => "/dashboard/cabinet?vue=" + tab + "&mois=" + m;
  const offset = (n: number) => {
    const d = new Date(month + "-01");
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  };
  const label = new Date(month + "-01").toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const tab = balances ? "soldes" : history ? "historique" : "mois";
  const ids = people.map((p) => p.id);
  const map = ready && balances ? await balancesFor(prisma, organizationId, ids) : null;
  const data =
    !balances && ready ? await sheet(prisma, { organizationId, userId, payroll }, month, people) : null;
  return (
    <>
      <PageTop title="Mon cabinet" icon="table">
        <Link className="textAction" href="/dashboard/absences">
          <Icon name="sun" />
          Congés
        </Link>
      </PageTop>
      <div id="board">
        <div className="cabinetView office">
          <div className="cabHeading">
            <h2>{balances ? "Soldes de congés" : history ? "Suivi des remises" : "Variables du mois"}</h2>
            {!balances ? (
              <div className="cabPager">
                <Link aria-label="Mois précédent" href={route(tab, offset(-1))}>
                  <Icon name="left" />
                </Link>
                <span>{label}</span>
                <Link aria-label="Mois suivant" href={route(tab, offset(1))}>
                  <Icon name="arrow" />
                </Link>
              </div>
            ) : null}
          </div>
          <p className="cabDesc">
            {balances
              ? "Rattachez chaque matricule à la bonne fiche, puis reprenez les jours restants du relevé de votre cabinet."
              : "Préparez le fichier de " +
                member.organization.name +
                ". Vous gardez la main sur l’envoi à votre cabinet."}
          </p>
          <nav className="cabTabs" aria-label="Dossier du cabinet">
            {[
              ["soldes", "Matricules et soldes"],
              ["mois", "Variables"],
              ["historique", "Remises"],
            ].map(([value, name]) => (
              <Link key={value} href={route(value)} aria-current={tab === value ? "page" : undefined}>
                {name}
              </Link>
            ))}
          </nav>
          {!ready ? (
            <div className="cabNotice">
              <h3>Mise à jour du dossier en attente</h3>
              <p>
                Les données du cabinet n’ont pas encore été activées sur cette base. Les fiches et les
                demandes de congés restent accessibles.
              </p>
              <Link href="/dashboard/employees">
                Voir mon équipe <Icon name="arrow" />
              </Link>
            </div>
          ) : !people.length && !history && !data?.history.length ? (
            <section className="cabEmpty">
              <h3>Commencez par votre équipe</h3>
              <p>
                Ajoutez vos salariés, même sans salaire de base. Vous pourrez ensuite associer leurs
                matricules, importer leurs soldes et préparer un fichier mensuel.
              </p>
              <div className="cabActions">
                <Link className="cabPrimary" href="/dashboard/employees/new">
                  Ajouter un salarié
                </Link>
                <Link href="/dashboard/employees/import">
                  Importer mon équipe <Icon name="arrow" />
                </Link>
              </div>
            </section>
          ) : balances && map ? (
            <Balances
              key={month + (q.salarie ?? "")}
              dossier={organizationId}
              people={people}
              selected={q.salarie}
              today={today}
              month={month}
              balances={Object.fromEntries(map)}
            />
          ) : data ? (
            <MonthlyFile key={month + tab} people={people} data={data} history={history} />
          ) : null}
        </div>
      </div>
    </>
  );
}
