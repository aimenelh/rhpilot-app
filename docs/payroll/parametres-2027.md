# Paramètres de paie 2027 : état au 3 décembre 2026

Le moteur s'arrête au 31 décembre 2026 (`ENGINE_LAST_SUPPORTED_DAY`) : aucun bulletin de 2027 ne peut être calculé avec des valeurs de 2026. La borne sera repoussée en une seule fois, quand toutes les lignes ci-dessous seront sourcées par un texte publié. Une valeur annoncée mais non publiée peut être saisie avec sa source, sans effet tant que la borne n'a pas bougé (c'est le cas du PMSS).

## Ce qui est connu

| Paramètre | Valeur 2027 | Source | Statut |
|---|---|---|---|
| PMSS / PASS | 4 075 € / 48 900 € | BOSS, communiqué du 16 octobre 2026 (+1,74 %) | Saisi dans `params.ts`, arrêté attendu avant le 31 décembre |
| Smic de la RGDU | 12,02 €/h si la version du Sénat est retenue (Smic du 1er janvier de l'année précédente) | PLFSS 2027, texte adopté par le Sénat en première lecture | À confirmer par la loi promulguée |
| Norme DSN | P27V01 | Note différentielle CT2026.1 / CT2027.1, Dsn-Val 2027.1.0.6 | Générateur prêt, contrôlé en CI (structure) |
| Codes APE | NAF 2025 dès la production DSN de janvier 2027 | net-entreprises, actualité du 8 octobre 2026 | Contrôle en place dans le générateur |
| Bulletin | Modèle rénové obligatoire au 1er janvier 2027 | Arrêté du 11 août 2025 | Livré le 29 novembre 2026 |

## Ce qui manque

| Paramètre | Ce qui l'attend | Quand |
|---|---|---|
| Smic au 1er janvier 2027 | Calcul légal de mi-décembre : inchangé (12,51 €) si la formule ne dépasse pas la hausse anticipée du 1er décembre | Décret ou communiqué vers le 15 décembre |
| Taux de cotisations 2027 (maladie, vieillesse, allocations familiales, FNAL, CSA, chômage, AGS) | LFSS 2027 promulguée, puis taux Urssaf publiés | Fin décembre |
| RGDU 2027 | LFSS 2027, article 7 : épargne salariale et PPV dans le calcul du coefficient, au 1er janvier (texte du Gouvernement) ou au 1er avril (texte du Sénat) ; paramètres T et Smic de référence | Fin décembre, puis décret |
| Indemnités de rupture | LFSS 2027, article 6 : exonération limitée à 1 PASS pour les ruptures prenant effet à compter du 1er janvier 2027 ; PLF 2027 pour la part fiscale. En DSN P27V01, types 11 et 13 de S21.G00.58.003 (part exonérée) | Fin décembre |
| Agirc-Arrco, CEG, CET, APEC | Délibération du conseil d'administration Agirc-Arrco pour 2027 | Décembre |
| Taux AT/MP | Notifications Carsat de chaque entreprise | Janvier |
| Frais professionnels 2027 (repas, titres-restaurant, mobilités) | Barèmes Urssaf 2027 | Janvier |
| Grilles du PAS non personnalisé et abattement des contrats courts | Loi de finances 2027 (CGI art. 204 H) ; grilles actuelles valables jusqu'au 30 avril 2027 | Après la loi de finances |
| Seuil d'exonération fiscale des apprentis 2027 | Smic annuel 2027 | Avec le Smic du 1er janvier |
| Minimum garanti | Décret Smic | Mi-décembre |

## Ordre de mise à jour prévu

1. Smic et minimum garanti dès le décret de mi-décembre (paramètres, migration des règles Smic en base, simulateurs publics).
2. Taux de cotisations, RGDU et indemnités de rupture dès la promulgation de la LFSS 2027, avec les tests contre le modèle social Urssaf de 2027.
3. Agirc-Arrco, frais professionnels, PAS.
4. Repousser `ENGINE_LAST_SUPPORTED_DAY`, lever la garde 2026 de `dsn-preparation.ts` et de `readLockedContributionSnapshot`, puis valider une paie de janvier 2027 calculée (et non plus décalée) avec Dsn-Val 2027 en CI.
