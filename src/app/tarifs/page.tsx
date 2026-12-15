import { PilotSite } from "@/components/pilot/PilotSite";

export const metadata = {
  title: "Tarifs",
  description:
    "Gratuit jusqu’à 3 salariés. Offre Pro : 15 € HT par mois et 3 € HT par salarié. Espace salarié inclus, sans coût par compte.",
};

export default function Page() {
  return <PilotSite section="tarifs" />;
}
