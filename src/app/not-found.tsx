import Link from "next/link";
import { MarketingPage, PageIntro } from "@/components/landing/MarketingPage";
import { PeepAlone } from "@/components/landing/HeroFact";
import { PERSONNAGES } from "@/components/landing/personnages";
import s from "@/components/landing/MarketingV2.module.css";

export default function NotFound() {
  return (
    <MarketingPage>
      <PageIntro
        title="Page introuvable"
        intro="L’adresse demandée n’existe pas ou a changé. Vous pouvez revenir à l’accueil ou découvrir le logiciel."
        tone="paper"
        scene={<PeepAlone peep={PERSONNAGES.accroupiCherche} />}
      >
        <div className={s.actions}>
          <Link href="/" className={s.primary}>
            Retour à l’accueil
          </Link>
          <Link href="/services" className={s.secondary}>
            Découvrir RH Pilot
          </Link>
        </div>
      </PageIntro>
    </MarketingPage>
  );
}
