-- RH Pilot — Smic au 1er décembre 2026
-- Source : décret n° 2026-1082 du 25 novembre 2026 portant relèvement du salaire minimum
-- de croissance (JO du 26 novembre 2026). France hors Mayotte : 12,51 €/h, 1 897,35 € pour
-- 35 heures. Mayotte : 9,71 €/h, 1 472,68 €. Sans cette version, le contrôle des minima
-- (Smic, apprentis, minima conventionnels) appliquait encore le Smic du 1er juin en décembre.

UPDATE "payroll_rule_versions"
SET "validUntil" = DATE '2026-11-30', "updatedAt" = NOW()
WHERE "id" IN ('payrule-smic-2026-06-france', 'payrule-smic-2026-06-mayotte')
  AND "validUntil" IS NULL;

INSERT INTO "payroll_rule_versions" (
  "id",
  "code",
  "version",
  "scope",
  "validFrom",
  "validUntil",
  "sourceName",
  "sourceUrl",
  "parameters",
  "status"
)
VALUES
(
  'payrule-smic-2026-12-france',
  'FR.SMIC.MONTHLY_GROSS',
  3,
  'FRANCE_HORS_MAYOTTE',
  DATE '2026-12-01',
  NULL,
  'Décret n° 2026-1082 du 25 novembre 2026 portant relèvement du salaire minimum de croissance',
  'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055143987',
  '{"territory":"METROPOLE_ET_OUTRE_MER_HORS_MAYOTTE","hourlyGrossCents":1251,"monthlyGrossCentsAt35Hours":189735,"monthlyHoursAt35Hours":151.67}'::jsonb,
  'VALIDATED'
),
(
  'payrule-smic-2026-12-mayotte',
  'FR.SMIC.MONTHLY_GROSS',
  3,
  'MAYOTTE',
  DATE '2026-12-01',
  NULL,
  'Décret n° 2026-1082 du 25 novembre 2026 portant relèvement du salaire minimum de croissance',
  'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055143987',
  '{"territory":"MAYOTTE","hourlyGrossCents":971,"monthlyGrossCentsAt35Hours":147268,"monthlyHoursAt35Hours":151.67}'::jsonb,
  'VALIDATED'
)
ON CONFLICT ("code", "version", "scope") DO NOTHING;
