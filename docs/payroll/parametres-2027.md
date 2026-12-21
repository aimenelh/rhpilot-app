# Passage de la paie à 2027

État vérifié le 21 décembre 2026 (relevé du matin ; précédent relevé le 17 décembre). La dernière période d’emploi calculable est décembre 2026. RH Pilot permet de préparer les variables de janvier pour le cabinet. Le calcul, la validation, la clôture et la DSN mensuelle de janvier restent bloqués. Le dépôt réel reste désactivé.

## Trois dates à distinguer

| Date | Utilisation | Exemple de référence |
|---|---|---|
| Mois de travail | Plafond social, taux sociaux, cumuls et norme de la DSN mensuelle | Décembre 2026, plafond mensuel de 4 005 €, P26V01 |
| Jour de versement | Choix du profil de prélèvement à la source ou de la grille applicable | 5 janvier 2027, taux fictif de 8,30 % au lieu des 5 % de décembre |
| Constitution du fichier | Date civile à Paris et norme des signalements | 6 janvier 2027, signalement en P27V01 |

Le jour du virement se saisit avant calcul. Une erreur de recalcul conserve le calcul précédent. La clôture fige la date et les montants. Pour corriger une date après clôture, il faut rouvrir le mois et recalculer avant toute remise. La réouverture et la régénération sont refusées après remise. Pour un ancien calcul sans jour explicite, le jour choisi doit rester dans le mois du calcul fiscal et respecter la validité du taux.

Le passage d’une année à l’autre reste bloqué pour les apprentis et les heures exonérées lorsque les cumuls fiscaux de l’année du versement sont nécessaires. Un CDD court sans taux personnalisé exige un abattement connu au jour du paiement. Les autres limites du moteur, dont la DSN d’avril, restent en vigueur.

## Valeurs documentées dans le moteur

| Paramètre | Valeur ou portée | Référence |
|---|---|---|
| Plafond de la Sécurité sociale | 4 075 € par mois en 2027, soit 48 900 € sur douze mois | [Arrêté du 18 novembre 2026, article 1](https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000055159299) |
| Retraite complémentaire | Taux de droit commun 2027 des tranches 1 et 2, CEG, CET et Apec, avec répartition employeur et salarié | [Circulaire Agirc-Arrco du 19 novembre 2026, pages 3 et 4](https://www.agirc-arrco.fr/storage/CirculaireAgircArrco2026-4sg-drj.pdf) et [barème 2027](https://reglementation.agirc-arrco.fr/home/baremes/listes-area/baremes/cotisations-au-regime-agirc-arrco-en-2027.html) |
| Smic et abattement des contrats courts | Pour décembre 2026, 12,51 € par heure et 778 € d’abattement. L’abattement s’arrête au 31 décembre, faute de valeur 2027 publiée. | [Net-entreprises, revalorisation de décembre](https://www.net-entreprises.fr/information-revalorisation-du-smic-au-1er-decembre-2026/) |
| Smic au 1er janvier 2027 | Inchangé à 12,51 € par heure hors Mayotte : la hausse anticipée du 1er décembre dépasse la revalorisation légale. Mayotte : 10,03 € par heure, 1 521,22 € par mois (version de règle en base, migration `20261221090000_smic_2027_01_mayotte`). | [Décret n° 2026-1196 du 17 décembre 2026](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055279332) et compte rendu du Conseil des ministres du 17 décembre 2026 |
| Norme DSN | P26V01 pour décembre 2026 même en janvier. Les rubriques APEN et APET sont absentes en P27V01. | [Net-entreprises, nomenclature NAF](https://www.net-entreprises.fr/nouvelle-nomenclature-naf-a-compter-de-janvier-2027/) et [suivi des contrôles](dsn-p27v01.md) |

Les paramètres datés sont dans `src/lib/payroll/bulletin/params.ts`. Chaque table expire indépendamment. `payrollPeriodBlocker` dans `bulletin/coverage.ts` applique en plus la borne commune `ENGINE_LAST_SUPPORTED_DAY`. Une norme DSN reconnue ne suffit pas à autoriser le calcul.

## Encore en attente au 21 décembre

| Paramètre | Situation | Conséquence |
|---|---|---|
| LFSS 2027 | Adoptée définitivement le 18 décembre (article 49, alinéa 3) ; saisines du Conseil constitutionnel annoncées, promulgation attendue d’ici le 31 décembre | Taux sociaux 2027, assiette de la RGDU (épargne salariale et PPV), plafond d’exonération des indemnités de rupture (1 PASS) et rachat de RTT non saisis : le texte peut encore être censuré |
| Smic de référence de la RGDU 2027 | Dépend du texte promulgué (Smic du 1er janvier 2026 dans la version du Sénat) | `RGDU_SMIC_HOURLY` s’arrête au 31 décembre 2026 |
| Abattement des contrats courts et seuil d’exonération des apprentis 2027 | Pas encore publiés par net-entreprises | Versement en janvier bloqué pour un CDD court sans taux personnalisé et pour les apprentis concernés |
| Dsn-Val 2027 | Toujours 2027.1.0.6 du 26 novembre (page net-entreprises au 21 décembre) | Aucune mise à jour de la CI |

## Avant d’ouvrir janvier

1. Vérifier les textes définitifs et leurs dates d’effet. Le [suivi parlementaire du PLFSS 2027](https://www.assemblee-nationale.fr/dyn/actualites-accueil-hub/depot-de-deux-motions-de-censure-suite-a-l-engagement-de-la-responsabilite-du-gouvernement-49-al.3-sur-le-projet-de-loi-de-financement-de-la-secu) ne suffit pas pour paramétrer la paie.
2. Dater et sourcer le Smic, le minimum garanti, les taux sociaux, le Smic de référence et les coefficients de la RGDU, les indemnités de rupture, les IJSS, les frais professionnels, l’exonération des apprentis, les heures supplémentaires et les règles de PAS. Vérifier les notifications AT/MP propres à chaque établissement. Synchroniser les versions de règles en base et les simulateurs.
3. Vérifier le traitement des cumuls sociaux et fiscaux, des arrêts à cheval sur deux années et des rubriques de rupture. Conserver un blocage explicite pour chaque situation non prise en charge.
4. Dans une branche de test, étendre la borne de couverture et comparer les montants de janvier à un jeu de référence indépendant et au modèle social Urssaf à jour. Adapter les tests de refus pour viser le premier mois réellement non couvert.
5. Contrôler avec Dsn-Val une DSN P27V01 issue du calcul de janvier sur PostgreSQL. Vérifier aussi décembre payé en janvier, un mois non couvert, la démonstration et la conservation des originaux. Ouvrir la période seulement après rapprochement des montants et des fichiers.

## Vérification reproductible

Les tests `year-change.test.ts`, `dsn-preparation-flow.test.ts` et `payment-date.integration.test.ts` couvrent le changement d’année, les blocages avant lecture nominative, le recalcul, la clôture, le PDF et les rubriques du fichier d’essai. L’intégration utilise une base PostgreSQL locale de test, avec des salariés fictifs. Les deux scripts Dsn-Val sont exécutés selon `.github/workflows/ci.yml`. Les cas 2027 décalés depuis 2026 ne valident que la structure.
