import type { Metadata, Viewport } from "next";
import { ClairePhone } from "@/components/telephone/ClairePhone";

export const metadata: Metadata = {
  title: { absolute: "Le téléphone de Claire" },
  description: "Tu as trouvé le téléphone de Claire. Elle dirige une entreprise de douze personnes. Fouille-le.",
  // Adresse de la campagne : la page est servie à la racine de letelephonedeclaire.fr.
  alternates: { canonical: "https://letelephonedeclaire.fr" },
  // Campagne en préparation : hors des moteurs de recherche jusqu'au lancement.
  robots: { index: false, follow: false },
  openGraph: {
    url: "https://letelephonedeclaire.fr",
    title: "Le téléphone de Claire",
    description: "Tu as trouvé le téléphone de Claire. Elle dirige une entreprise de douze personnes. Fouille-le.",
  },
};

export const viewport: Viewport = { themeColor: "#000000" };

// La date de la visite est fixée côté serveur : les dates de l'histoire sont les mêmes au rendu et à l'hydratation.
export const dynamic = "force-dynamic";

export default function TelephonePage() {
  return <ClairePhone today={new Date().toISOString()} />;
}
