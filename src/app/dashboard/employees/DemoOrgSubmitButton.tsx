"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { FieldHint } from "@/components/ui/Field";
import { AmbientGlow } from "@/components/landing/AmbientGlow";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? "Génération en cours..." : "Générer une entreprise de démonstration"}
    </Button>
  );
}

// Affiché tant que le formulaire est en soumission — couvre tout le
// temps réel de génération côté serveur (création des 15 salariés et
// de leurs parcours), pas seulement le court instant de la navigation
// qui suit. useFormStatus fonctionne ici car ce composant est rendu
// à l'intérieur du même <form> que le bouton (voir employees/page.tsx).
function GenerationOverlay() {
  const { pending } = useFormStatus();
  if (!pending) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
      <AmbientGlow />
      <div className="relative flex flex-col items-center gap-5">
        <span aria-hidden="true" className="size-8 animate-spin rounded-full border-2 border-current border-r-transparent" />
        <p className="text-sm font-medium text-ink-soft">Préparation de vos données...</p>
      </div>
    </div>
  );
}

export function DemoOrgSubmitButton() {
  return (
    <div>
      <SubmitButton />
      <FieldHint>
        Génère 15 salariés fictifs pour découvrir RH Pilot. Ces fiches ne comptent jamais dans
        la limite du plan Gratuit ni dans la facturation. Elles sont automatiquement archivées
        après 48h, sauf si vous passez sur Pro entre-temps.
      </FieldHint>
      <GenerationOverlay />
    </div>
  );
}
