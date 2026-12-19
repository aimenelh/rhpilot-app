import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { getCurrentMembership } from "@/lib/auth";
import { canUsePayroll } from "@/lib/payrollAccess";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import "./settings.css";

export const metadata = { title: "Configuration" };
export const dynamic = "force-dynamic";
export default async function ConfigurationPage({ searchParams }: { searchParams: { saved?: string } }) {
  const member = await getCurrentMembership();
  if (!member) redirect("/dashboard");
  const admin = isOrganizationAdmin(member);
  function row(url: string, label: string, hint: string) {
    return (
      <Link href={"/dashboard/" + url} className="cfgEntry" prefetch={false}>
        <span>
          <b>{label}</b>
          <small>{hint}</small>
        </span>
        <Icon name="right" />
      </Link>
    );
  }
  return (
    <>
      <PageTop title="Configuration" icon="sliders" />
      <div id="board">
        <div className="office settingsDesk">
          <div className="officeTitle">
            <h2>{member.organization.name}</h2>
          </div>
          {!admin && searchParams?.saved === "role" ? (
            <p className="cfgNotice" role="status">
              Votre fonction a été enregistrée.
            </p>
          ) : null}
          <div className="cfgColumns">
            <div>
              {admin ? (
                <>
                  <section className="cfgGroup">
                    <h3>Entreprise et équipe</h3>
                    {row(
                      "configuration/organisation",
                      "Informations de l’entreprise",
                      "Identité, convention, congés et paie",
                    )}
                    {row("configuration/sites", "Sites et établissements", "Rattacher ou transférer des salariés")}
                    {row("team", "Équipe RH et accès", "Inviter un membre ou modifier ses droits")}
                    {row("manager", "Délégations de congés", "Choisir qui peut accepter les demandes")}
                  </section>
                  <section className="cfgGroup">
                    <h3>Parcours et rappels</h3>
                    {row("configuration/parcours", "Modèles de parcours", "Consulter les étapes et les délais")}
                    {row(
                      "configuration/notifications",
                      "Rappels automatiques",
                      "Prévenir les bonnes personnes à temps",
                    )}
                    {row("regles", "Règles de congés", "Périodes, délais et priorités")}
                    {row("obligations", "Obligations RH", "Suivre les échéances")}
                  </section>
                </>
              ) : null}
              {!admin ? (
                <section className="cfgGroup">
                  <h3>Mon compte</h3>
                  {row("configuration/organisation", "Ma fonction", "Attribution des tâches")}
                  {row("notifications", "Mes notifications", "Résumés par e-mail et historique")}
                </section>
              ) : null}
            </div>
            <div>
              {admin ? (
                <>
                  <section className="cfgGroup">
                    <h3>Mon compte</h3>
                    {row("configuration/organisation?rubrique=role", "Ma fonction", "Attribution des tâches")}
                    {row("notifications", "Mes notifications", "Résumés par e-mail et historique")}
                    {row("billing", "Facturation", "Abonnement et factures")}
                  </section>
                  <section className="cfgGroup">
                    <h3>Données</h3>
                    {row("employees/import", "Importer des salariés", "Vérifier le fichier avant de l’ajouter")}
                    {canUsePayroll(member) ? row("payroll", "Paie", "Profils et variables") : null}
                    <details>
                      <summary>Exporter des données</summary>
                      <div className="cfgActions">
                        <a className="cfgBtn" href="/api/export/employees">
                          Salariés <Icon name="download" />
                        </a>
                        <a className="cfgBtn" href="/api/export/organization">
                          Organisation <Icon name="download" />
                        </a>
                      </div>
                    </details>
                  </section>
                </>
              ) : null}
              <section className="cfgGroup">
                <h3>RH Pilot</h3>
                {row("help", "Besoin d’aide ?", "Contacter l’équipe")}
                {row("configuration/a-propos", "À propos", "Découvrir RH Pilot")}
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
