import { PilotSite } from "@/components/pilot/PilotSite";
import Link from "next/link";

export const metadata = {
  title: "Espace salarié : bulletins, congés et documents",
  description:
    "Chaque salarié retrouve ses bulletins de paie, ses congés, ses demandes d’absence et ses documents de fin de contrat sur son téléphone. Inclus dans RH Pilot, sans coût par compte.",
  alternates: { canonical: "/espace-salarie" },
};
const LAW = [
  {
    title: "Le droit de refuser le bulletin électronique",
    ref: "Code du travail, art. L3243-2",
    text: "Le salarié peut demander le papier à tout moment, depuis son espace. Son choix est horodaté et pris en compte tout de suite. Ses bulletins suivants ne sont plus publiés en ligne.",
  },
  {
    title: "L’information avant le premier bulletin",
    ref: "Code du travail, art. D3243-7",
    text: "RH Pilot prépare la note d’information à faire signer et garde sa date de remise. Le premier bulletin électronique n’est publié qu’un mois plus tard, ou dès l’embauche.",
  },
  {
    title: "Cinquante ans de disponibilité",
    ref: "Code du travail, art. D3243-8",
    text: "Les bulletins restent consultables après le départ du salarié et même si vous quittez RH Pilot. Il peut tout récupérer en une archive. Une fermeture du service serait annoncée trois mois avant.",
  },
  {
    title: "Une trace de chaque étape",
    ref: "Journal de l’espace salarié",
    text: "Mise à disposition, e-mail envoyé, ouverture par le salarié, tout est enregistré. Un document publié n’est jamais modifié. Une correction le remplace et le salarié en est prévenu.",
  },
];

export default function Page() {
  return (
    <PilotSite section="espace-salarie">
      <div className="native-inner staffStory">
        <section>
          <div>
            <h2>Côté employeur</h2>
            <p>
              Une fois la paie validée, « Mettre à disposition » dépose le bulletin dans l’espace du salarié. Il reçoit
              un e-mail sans pièce jointe et vous voyez qui a ouvert son bulletin.
            </p>
          </div>
          <div>
            <h3>Une invitation depuis la fiche</h3>
            <p>
              Vous saisissez l’adresse personnelle du salarié et l’invitez. Son compte ne donne aucun accès au reste de
              RH Pilot.
            </p>

            <h3>Les documents de fin de contrat</h3>
            <p>
              Le certificat de travail et le reçu pour solde de tout compte sont produits par RH Pilot. L’attestation
              France Travail se dépose en PDF.
            </p>

            <h3>Le papier pour ceux qui le demandent</h3>
            <p>Les salariés qui refusent le format électronique sont listés à part, avec le PDF du mois à imprimer.</p>
          </div>
        </section>
        <section>
          <h2>La remise des bulletins</h2>
          <div>
            {LAW.map((item) => (
              <details key={item.title}>
                <summary>{item.title}</summary>
                <p>{item.text}</p>
                <small>{item.ref}</small>
              </details>
            ))}
          </div>
        </section>
        <section>
          <div>
            <h2>Questions fréquentes</h2>
            <Link href="/questions">Toutes les questions</Link>
          </div>
          <div>
            <details>
              <summary>Combien coûte l’espace salarié ?</summary>
              <p>
                Il est inclus dans RH Pilot, sans supplément. Votre abonnement dépend du nombre de salariés suivis, pas
                du nombre de comptes ouverts.
              </p>
            </details>
            <details>
              <summary>Que se passe-t-il quand un salarié quitte l’entreprise ?</summary>
              <p>
                Il garde l’accès à ses bulletins et à ses documents de sortie. Vous pouvez aussi lui remettre une
                archive de tous ses documents depuis sa fiche.
              </p>
            </details>
            <details>
              <summary>Et si un bulletin doit être corrigé ?</summary>
              <p>
                Vous republiez le bulletin corrigé. Il remplace le précédent dans l’espace du salarié, qui reçoit un
                e-mail. L’ancienne version reste dans le journal.
              </p>
            </details>
            <details>
              <summary>Mes salariés peuvent-ils voir les données des autres ?</summary>
              <p>
                Non. Chaque salarié ne voit que ses propres documents et demandes. Le compte salarié ne donne aucun
                accès au tableau de bord RH.
              </p>
            </details>
          </div>
        </section>
      </div>
    </PilotSite>
  );
}
