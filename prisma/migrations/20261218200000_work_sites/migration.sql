BEGIN;

-- CreateTable
CREATE TABLE "work_sites" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "postcode" TEXT,
    "siret" TEXT,
    "archivedOn" DATE,
    "revision" TEXT NOT NULL,

    CONSTRAINT "work_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_assignments" (
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "since" DATE NOT NULL,
    "siteId" TEXT,
    "revision" TEXT NOT NULL,

    CONSTRAINT "site_assignments_pkey" PRIMARY KEY ("organizationId","employeeId","since")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_sites_organizationId_id_key" ON "work_sites"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "work_sites_organizationId_nameKey_key" ON "work_sites"("organizationId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "work_sites_organizationId_siret_key" ON "work_sites"("organizationId", "siret");

-- CreateIndex
CREATE INDEX "site_assignments_organizationId_siteId_since_idx" ON "site_assignments"("organizationId", "siteId", "since");

-- AddForeignKey
ALTER TABLE "work_sites" ADD CONSTRAINT "work_sites_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_assignments" ADD CONSTRAINT "site_assignments_organizationId_employeeId_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "employees"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_assignments" ADD CONSTRAINT "site_assignments_organizationId_siteId_fkey" FOREIGN KEY ("organizationId", "siteId") REFERENCES "work_sites"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
