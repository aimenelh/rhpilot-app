BEGIN;

CREATE TABLE "leave_delegations" (
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "revision" TEXT NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  CONSTRAINT "leave_delegations_pkey" PRIMARY KEY ("organizationId", "membershipId"),
  CONSTRAINT "leave_delegations_dates" CHECK ("endsOn" >= "startsOn"),
  CONSTRAINT "leave_delegations_organizationId_membershipId_fkey"
    FOREIGN KEY ("organizationId","membershipId") REFERENCES "memberships"("organizationId","id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

-- Un retour dans l’entreprise ou un nouveau rôle ne doit jamais réactiver une délégation.
CREATE FUNCTION clear_leave_delegation_on_membership_change() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "leave_delegations" WHERE "organizationId" = NEW."organizationId" AND "membershipId" = NEW."id";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "clear_leave_delegation_on_membership_change"
  AFTER UPDATE OF "deletedAt", "accessRole", "userId" ON "memberships"
  FOR EACH ROW WHEN (OLD."deletedAt" IS DISTINCT FROM NEW."deletedAt"
    OR OLD."accessRole" IS DISTINCT FROM NEW."accessRole" OR OLD."userId" IS DISTINCT FROM NEW."userId")
  EXECUTE FUNCTION clear_leave_delegation_on_membership_change();

COMMIT;
