BEGIN;

DELETE FROM "person_profile" WHERE "archivedAt" IS NOT NULL;

DROP INDEX "person_profile_accountId_archivedAt_idx";

ALTER TABLE "person_profile" DROP COLUMN "archivedAt";

CREATE INDEX "person_profile_accountId_idx" ON "person_profile"("accountId");

COMMIT;
