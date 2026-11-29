/**
 * Les personnages du site : la bibliothèque Open Peeps de Pablo Stanley
 * (dessinée à la main, licence CC0), encre recolorée en #17181C.
 * Toujours les mêmes, d'une page à l'autre : c'est ce qui en fait une identité.
 * Dimensions = viewBox du fichier, pour réserver la place avant chargement.
 */
export type Personnage = { src: string; width: number; height: number };

const p = (name: string, width: number, height: number): Personnage => ({
  src: `/illustrations/personnages/${name}.svg`,
  width,
  height,
});

export const PERSONNAGES = {
  pointeIdee: p("pointe-idee", 309, 652),
  chapeauExplique: p("chapeau-explique", 321, 699),
  carreExplique: p("carre-explique", 321, 692),
  casquetteBrasCroises: p("casquette-bras-croises", 260, 674),
  lunettesExplique: p("lunettes-explique", 321, 691),
  chignonPointe: p("chignon-pointe", 309, 617),
  arriveMarche: p("arrive-marche", 246, 713),
  chemisePois: p("chemise-pois", 198, 669),
  marcheTelephone: p("marche-telephone", 246, 677),
  voileDebout: p("voile-debout", 304, 680),
  blazerDebout: p("blazer-debout", 249, 672),
  casquetteDebout: p("casquette-debout", 213, 706),
  assiseReflechit: p("assise-reflechit", 346, 510),
  assisJambeTendue: p("assis-jambe-tendue", 365, 577),
  accroupiCherche: p("accroupi-cherche", 340, 465),
} satisfies Record<string, Personnage>;
