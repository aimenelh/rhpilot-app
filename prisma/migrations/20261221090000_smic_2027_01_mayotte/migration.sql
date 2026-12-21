-- RH Pilot — Smic au 1er janvier 2027
-- France hors Mayotte : pas de revalorisation, la hausse anticipée du 1er décembre 2026 dépasse
-- la revalorisation légale (compte rendu du Conseil des ministres du 17 décembre 2026). La version
-- du 1er décembre (12,51 €/h) reste donc ouverte.
-- Mayotte : décret n° 2026-1196 du 17 décembre 2026 (JO du 18 décembre), 10,03 €/h à compter du
-- 1er janvier 2027, soit 1 521,22 € pour 35 heures hebdomadaires.

UPDATE "payroll_rule_versions"
SET "validUntil" = DATE '2026-12-31', "updatedAt" = NOW()
WHERE "id" = 'payrule-smic-2026-12-mayotte'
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
VALUES (
  'payrule-smic-2027-01-mayotte',
  'FR.SMIC.MONTHLY_GROSS',
  4,
  'MAYOTTE',
  DATE '2027-01-01',
  NULL,
  'Décret n° 2026-1196 du 17 décembre 2026 portant relèvement du salaire minimum de croissance à Mayotte',
  'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055279332',
  '{"territory":"MAYOTTE","hourlyGrossCents":1003,"monthlyGrossCentsAt35Hours":152122,"monthlyHoursAt35Hours":151.67}'::jsonb,
  'VALIDATED'
)
ON CONFLICT ("code", "version", "scope") DO NOTHING;
