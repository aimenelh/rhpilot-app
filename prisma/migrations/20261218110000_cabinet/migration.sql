-- CreateTable
CREATE TABLE "cabinet_profiles" (
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "weekdays" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinet_profiles_pkey" PRIMARY KEY ("organizationId","employeeId")
);

-- CreateTable
CREATE TABLE "cabinet_balances" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "asOf" DATE NOT NULL,
    "unit" TEXT NOT NULL,
    "companyWeek" TEXT,
    "remaining" DECIMAL(7,2) NOT NULL,
    "accruing" DECIMAL(7,2),
    "actorUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinet_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cabinet_variables" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinet_variables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cabinet_batches" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "destination" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "includesPayroll" BOOLEAN NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cabinet_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_profiles_organizationId_reference_key" ON "cabinet_profiles"("organizationId", "reference");

-- CreateIndex
CREATE INDEX "cabinet_balances_organizationId_employeeId_asOf_createdAt_idx" ON "cabinet_balances"("organizationId", "employeeId", "asOf", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_variables_organizationId_month_employeeId_code_key" ON "cabinet_variables"("organizationId", "month", "employeeId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "cabinet_batches_organizationId_month_version_key" ON "cabinet_batches"("organizationId", "month", "version");

-- AddForeignKey
ALTER TABLE "cabinet_profiles" ADD CONSTRAINT "cabinet_profiles_organizationId_employeeId_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "employees"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cabinet_balances" ADD CONSTRAINT "cabinet_balances_organizationId_employeeId_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "employees"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cabinet_variables" ADD CONSTRAINT "cabinet_variables_organizationId_employeeId_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "employees"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cabinet_batches" ADD CONSTRAINT "cabinet_batches_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
