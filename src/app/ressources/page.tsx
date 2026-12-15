import { PilotSite } from "@/components/pilot/PilotSite";

export const metadata = {
  title: "Ressources",
  description:
    "Articles sur les obligations RH des TPE et PME : délais, réformes, contrôles, avec les sources officielles.",
};

export default function Page() {
  return <PilotSite section="ressources" />;
}
