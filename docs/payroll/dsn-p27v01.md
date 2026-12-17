# DSN P27V01 (janvier 2027) : impacts sur le générateur RH Pilot

Relevé du 29 novembre 2026. Sources : note différentielle CT2026.1.2 / CT2027.1.3 (net-entreprises, `dsn-P27V01-note-differentielle-CT2026.1-CT2027.1.pdf`) ; page « Nouvelle nomenclature NAF à compter de janvier 2027 » ; page Dsn-Val (version 2027.1.0.6 du 26 novembre 2026, SHA-256 `5073f183730e6a0d514a2c13b62232569c252c30f5c77308954de0d94201a976`, relevé sur le runner GitHub depuis `dsn-val.net-entreprises.fr`).

Certaines tables de la note sont des images (contrôles de datation 4.4.12) et les conditions exactes des rubriques « C » ne figurent pas dans le texte : elles seront établies par la validation Dsn-Val 2027 en CI, pas déduites.

## Vérification du 17 décembre 2026

L’espace DSN propose les années de norme prises en charge. Par défaut, il sélectionne l’année du dernier mois clôturé de l’entreprise ou, en l’absence de clôture, l’année de Paris si elle est couverte. Le formulaire P27 conserve le code APEN historique de P26. Chaque archive affiche sa propre norme. Les signalements suivent la date de constitution à Paris.

| Outil officiel | Résultat sur les données fictives |
|---|---|
| Dsn-Val 2026.1.0.19 | 52 fichiers acceptés sans anomalie, dont décembre payé le 5 janvier 2027. Le fichier invalide et le témoin NAF 2025 sont refusés. |
| Dsn-Val 2027.1.0.6 | 25 fichiers acceptés sans anomalie, témoin invalide refusé. Les montants des tests de structure proviennent du moteur 2026. |

La DSN mensuelle issue d’un calcul de janvier 2027 reste bloquée dans l’application. Les [conditions d’ouverture](parametres-2027.md) détaillent les paramètres et les tests restants.

## Livraison du 3 décembre 2026

- `src/lib/payroll/dsn-norm.ts` : norme dérivée du mois principal déclaré (DSN mensuelle) ou de l'année du fichier (signalements). NAF rév. 2 et NAF 2025 distinguées par leur lettre finale (Z ou A à F, contre Y ou G à L).
- Codes APE en P26V01 : net-entreprises annonce la NAF 2025 « quelle que soit la norme » dès la production de janvier 2027, mais Dsn-Val 2026.1.0.19 refuse un code NAF 2025 en APEN/APET (CRE-11, table NAF rév. 2), même pour un fichier daté de 2027 (CI du 3 décembre 2026). RH Pilot exige la NAF rév. 2 pour un fichier constitué en 2026, admet les deux ensuite, et l'export de la DSN de décembre 2026 le signale. La CI garde un témoin NAF 2025 qui doit être refusé : s'il devient accepté par une nouvelle version de Dsn-Val, revoir `apeNomenclaturesFor`.
- `dsn-p26v01.ts` : APEN et APET omis en P27V01, année de naissance 19xx ou 20xx contrôlée.
- `dsn-locked-contributions.ts` : en P27V01, 146 = Agirc-Arrco et CEG patronales T2 hors CET, 148 = CET patronale (base 03, OPS Urssaf). Version de correspondance `P27V01-RG-2027.1`.
- `dsn-work-event.ts` et archives : P27V01 pour un signalement constitué en 2027.
- CI : `scripts/payroll/verify-dsn-val-2027.ts` contrôle 25 cas P27V01 avec Dsn-Val 2027.1.0.6 (cas calculés en 2026 puis décalés d'un an : contrôle de structure, pas des montants 2027), et `verify-dsn-val.ts` contrôle la DSN de décembre 2026 constituée en janvier 2027. Premier passage : les 25 cas P27V01 acceptés sans anomalie.
- Reste fermé : la DSN d'un mois de 2027 depuis l'application, tant que les paramètres de paie 2027 ne sont pas chargés (voir `parametres-2027.md`).

## État avant cette livraison

- `dsn-preparation.ts` refuse tout exercice autre que 2026 ; `dsn-work-event.ts` refuse tout signalement déposé hors 2026. Aucun fichier de 2027 ne peut partir dans l'ancienne norme.
- Le moteur de paie refuse les mois de 2027 tant que les paramètres 2027 ne sont pas sourcés (`ENGINE_LAST_SUPPORTED_DAY`).
- Le dépôt réel reste désactivé : les fichiers sont des pré-contrôles.

## Inventaire initial des impacts du 29 novembre 2026

| Rubrique | Changement P27V01 | Fichier concerné |
|---|---|---|
| S10.G00.00.006 | `P27V01` pour les DSN dont le mois principal déclaré est en 2027 | `dsn-p26v01.ts`, `dsn-work-event.ts`, `dsn-val-report.ts` |
| S21.G00.06.003 (APEN), S21.G00.11.002 (APET) | Supprimées : ne plus les émettre en P27V01 | `dsn-p26v01.ts` |
| Code APE en P26V01 | À partir de la production de janvier 2027, codification NAF 2025 même en P26V01 (DSN de décembre 2026 déposée en janvier) | `dsn-p26v01.ts` (contrôle `assertNaf`), Configuration > Organisation |
| S21.G00.85.002 | APE du lieu de travail seulement s'il n'a pas de SIRET (non émis aujourd'hui) | aucun |
| S21.G00.81.001 | `146` = Agirc-Arrco et CEG part patronale T2 **hors CET** ; nouveau `148` = CET part patronale ; `105` supprimé (non utilisé) | `dsn-locked-contributions.ts` (lignes 131/146) |
| S21.G00.81.008 | Nouveau taux de cotisation patronale, conditionnel, pour les cotisations Urssaf et MSA | `dsn-p26v01-complete.ts` |
| S21.G00.40.084 / .085 | Proratisation du PSS et maintien d'assiette forfait jours réduits, conditionnels | `dsn-p26v01.ts` (bloc contrat) |
| S21.G00.40.086 | Ne pas renseigner en P27V01 | aucun |
| S21.G00.75 | Nouveau bloc « Aménagement du temps de travail » (motifs 114, 116, 607, 627…), obligatoire quand il existe | hors périmètre actuel (temps partiel thérapeutique bloqué) : garder bloqué |
| S21.G00.51.011 | Nouveau type `036` (HS/HC aléatoires exclues d'une réduction ou exonération), heures obligatoires | `dsn-p26v01.ts` si le cas est couvert |
| S21.G00.52.001 | Types 052 à 054 : période de rattachement close avant 2027, ensuite bloc 59 | primes : vérifier les types émis |
| S21.G00.58.003 | Nouveaux types 11, 13 (part exonérée des indemnités de rupture), 14, 15 | ruptures : `dsn-termination.ts` |
| S21.G00.54.001 | PPVE : nouveaux types 52 et 53 | non émis |
| S21.G00.65.001 | Motifs 609, 648, 681 supprimés ; motifs 605, 612, 628… interdits pour une suspension commençant en 2027 | absences : vérifier le mapping |
| S21.G00.60.001 | Valeur réservée 25 ajoutée | signalements : aucun impact |
| S21.G00.30.006 | Année de naissance limitée à 19xx et 20xx | contrôle à ajouter |
| S20.G00.05.003 / .014 | Fraction au format n (11 pour une entreprise non fractionnée, inchangé) ; `05.014` seulement en cas de fractionnement | aucun |

## Plan initial du 29 novembre 2026

1. Paramètre de norme dérivé du mois principal déclaré, un seul générateur pour P26V01 et P27V01.
2. Retrait APEN/APET, CET patronale en 148, taux patronal 81.008.
3. Fixtures de janvier 2027 validées par Dsn-Val 2027.1.0.6 en CI, avec le même témoin invalide qu'en 2026 ; itérer sur les anomalies remontées.
4. Lever les gardes 2026 de `dsn-preparation.ts` et `dsn-work-event.ts` seulement quand toutes les fixtures P27V01 passent et que les paramètres de paie 2027 sont chargés.
