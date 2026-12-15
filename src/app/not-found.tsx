import Link from "next/link";
import { LegalDocument } from "@/components/landing/LegalDocument";
import { Icon } from "@/components/atelier/Studio";
export default function NotFound() {
  return (
    <LegalDocument missing title="Page introuvable" intro="L’adresse demandée n’existe pas ou a changé.">
      <Link href="/">
        <Icon name="left" />
        Retour à l’accueil
      </Link>
      <Link href="/services">
        Découvrir RH Pilot <Icon name="arrow" />
      </Link>
    </LegalDocument>
  );
}
