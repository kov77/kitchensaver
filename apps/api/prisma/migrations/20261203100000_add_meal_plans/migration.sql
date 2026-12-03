-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'SAVED', 'ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "meal_plan" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "label" TEXT,
    "periodStartDate" DATE NOT NULL,
    "periodDays" SMALLINT NOT NULL,
    "timezone" TEXT NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "archivedAt" TIMESTAMPTZ(3),
    "config" JSONB NOT NULL,
    "extraPortions" SMALLINT NOT NULL DEFAULT 0,
    "currentRevision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "meal_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_participant" (
    "planId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "snapshotSchemaVersion" SMALLINT NOT NULL DEFAULT 1,
    "goalSnapshot" JSONB NOT NULL,
    "restrictionsSnapshot" JSONB NOT NULL,
    "preferencesSnapshot" JSONB NOT NULL,
    "selectedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dailyKcalOverride" INTEGER,
    "kcalWarningConfirmedFor" INTEGER,

    CONSTRAINT "plan_participant_pkey" PRIMARY KEY ("planId","personId")
);

-- CreateIndex
CREATE INDEX "meal_plan_accountId_status_periodStartDate_idx" ON "meal_plan"("accountId", "status", "periodStartDate");

-- CreateIndex
CREATE UNIQUE INDEX "meal_plan_id_accountId_key" ON "meal_plan"("id", "accountId");

-- CreateIndex
CREATE INDEX "plan_participant_personId_idx" ON "plan_participant"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "person_profile_id_accountId_key" ON "person_profile"("id", "accountId");

-- AddForeignKey
ALTER TABLE "meal_plan" ADD CONSTRAINT "meal_plan_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "plan_participant" ADD CONSTRAINT "plan_participant_planId_accountId_fkey" FOREIGN KEY ("planId", "accountId") REFERENCES "meal_plan"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "plan_participant" ADD CONSTRAINT "plan_participant_personId_accountId_fkey" FOREIGN KEY ("personId", "accountId") REFERENCES "person_profile"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;


ALTER TABLE "meal_plan"
    ADD CONSTRAINT "meal_plan_label_length" CHECK ("label" IS NULL OR (btrim("label") <> '' AND char_length("label") <= 80)),
    ADD CONSTRAINT "meal_plan_period_days_range" CHECK ("periodDays" BETWEEN 1 AND 7),
    ADD CONSTRAINT "meal_plan_timezone_not_empty" CHECK (btrim("timezone") <> ''),
    ADD CONSTRAINT "meal_plan_extra_portions_range" CHECK ("extraPortions" BETWEEN 0 AND 20),
    ADD CONSTRAINT "meal_plan_revision_positive" CHECK ("currentRevision" >= 1),
    ADD CONSTRAINT "meal_plan_archived_at" CHECK (("status" = 'ARCHIVED') = ("archivedAt" IS NOT NULL)),
    ADD CONSTRAINT "meal_plan_config_object" CHECK (
        jsonb_typeof("config") = 'object' AND COALESCE(("config" ->> 'schemaVersion') ~ '^[1-9][0-9]*$', false)
    );

ALTER TABLE "plan_participant"
    ADD CONSTRAINT "plan_participant_snapshot_version_positive" CHECK ("snapshotSchemaVersion" >= 1),
    ADD CONSTRAINT "plan_participant_snapshots_are_objects" CHECK (
        jsonb_typeof("goalSnapshot") = 'object'
        AND jsonb_typeof("restrictionsSnapshot") = 'object'
        AND jsonb_typeof("preferencesSnapshot") = 'object'
    ),
    ADD CONSTRAINT "plan_participant_override_minimum" CHECK ("dailyKcalOverride" IS NULL OR "dailyKcalOverride" >= 800),
    ADD CONSTRAINT "plan_participant_override_confirmation" CHECK (
        "kcalWarningConfirmedFor" IS NULL
        OR ("dailyKcalOverride" IS NOT NULL AND "kcalWarningConfirmedFor" = "dailyKcalOverride")
    );

CREATE FUNCTION plan_status_move_allowed(old_status "PlanStatus", new_status "PlanStatus") RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE old_status
        WHEN 'DRAFT' THEN new_status IN ('DRAFT', 'SAVED', 'ARCHIVED')
        WHEN 'SAVED' THEN new_status IN ('SAVED', 'ACTIVE', 'ARCHIVED')
        WHEN 'ACTIVE' THEN new_status IN ('ACTIVE', 'ARCHIVED')
        ELSE new_status = 'ARCHIVED'
    END
$$;

CREATE FUNCTION guard_meal_plan_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId" THEN
        RAISE EXCEPTION 'The id and the owner of a meal plan cannot change' USING ERRCODE = '23000';
    END IF;
    IF NOT plan_status_move_allowed(OLD."status", NEW."status") THEN
        RAISE EXCEPTION 'A meal plan cannot move from % to %', OLD."status", NEW."status" USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "meal_plan_guard" BEFORE UPDATE ON "meal_plan"
    FOR EACH ROW EXECUTE FUNCTION guard_meal_plan_row();

CREATE FUNCTION guard_plan_participant_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_status "PlanStatus";
BEGIN
    SELECT p."status" INTO plan_status FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR SHARE;
    IF plan_status = 'ARCHIVED' THEN
        RAISE EXCEPTION 'A participant of an archived meal plan cannot be added or changed' USING ERRCODE = '23000';
    END IF;
    IF TG_OP = 'UPDATE' AND (
        NEW."planId" <> OLD."planId"
        OR NEW."personId" <> OLD."personId"
        OR NEW."accountId" <> OLD."accountId"
        OR NEW."snapshotSchemaVersion" <> OLD."snapshotSchemaVersion"
        OR NEW."goalSnapshot" IS DISTINCT FROM OLD."goalSnapshot"
        OR NEW."restrictionsSnapshot" IS DISTINCT FROM OLD."restrictionsSnapshot"
        OR NEW."preferencesSnapshot" IS DISTINCT FROM OLD."preferencesSnapshot"
        OR NEW."selectedAt" <> OLD."selectedAt"
    ) THEN
        RAISE EXCEPTION 'The identity and the snapshots of a plan participant cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "plan_participant_guard" BEFORE INSERT OR UPDATE ON "plan_participant"
    FOR EACH ROW EXECUTE FUNCTION guard_plan_participant_row();
