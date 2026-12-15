import { PilotSite } from "@/components/pilot/PilotSite";
import { FounderVideo } from "@/components/landing/FounderChapter";
import a from "./APropos.module.css";

export const metadata = {
  title: "À propos",
  description:
    "RH Pilot est conçu et développé à Montpellier par Aimen El Housseini, après un Bachelor et un Master RH en alternance.",
};

export default function Page() {
  return (
    <PilotSite section="a-propos">
      <section className="native-inner" id="histoire-video">
        <h2>Les débuts de RH Pilot</h2>
        <FounderVideo className={a.video} />
      </section>
    </PilotSite>
  );
}
