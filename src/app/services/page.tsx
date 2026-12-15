import { PilotSite } from "@/components/pilot/PilotSite";

export const metadata = {
  title: "Le logiciel RH Pilot : salariés, parcours et échéances",
  description:
    "Découvrez RH Pilot : dossiers salariés, parcours RH, documents, calendrier, rappels et copilote. Essayez le logiciel sans compte.",
  alternates: { canonical: "/services" },
};

export default function Page() {
  return <PilotSite section="services" />;
}
