import { PilotSite } from "@/components/pilot/PilotSite";

export const metadata = {
  title: "Contact",
  description: "Contacter RH Pilot : question sur le logiciel, démonstration, accès anticipé au calcul de la paie.",
};

export default function Page() {
  return <PilotSite section="contact" />;
}
