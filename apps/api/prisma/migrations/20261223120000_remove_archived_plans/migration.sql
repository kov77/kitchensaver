BEGIN;

DELETE FROM "meal_plan" WHERE "status" = 'ARCHIVED';

CREATE OR REPLACE FUNCTION guard_meal_plan_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId" THEN
        RAISE EXCEPTION 'The id and the owner of a meal plan cannot change' USING ERRCODE = '23000';
    END IF;
    IF NOT plan_status_move_allowed(OLD."status", NEW."status") THEN
        RAISE EXCEPTION 'A meal plan cannot move from % to %', OLD."status", NEW."status" USING ERRCODE = '23000';
    END IF;
    IF (NEW."periodStartDate" <> OLD."periodStartDate" OR NEW."periodDays" <> OLD."periodDays") AND EXISTS (
        SELECT 1 FROM "plan_meal" m
        WHERE m."planId" = OLD."id"
          AND (m."mealDate" < NEW."periodStartDate" OR m."mealDate" > NEW."periodStartDate" + (NEW."periodDays" - 1))
    ) THEN
        RAISE EXCEPTION 'The period of a meal plan cannot leave a meal outside it' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_plan_participant_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM "meal_plan" owner_plan WHERE owner_plan."id" = NEW."planId" FOR NO KEY UPDATE;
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

CREATE OR REPLACE FUNCTION guard_plan_meal_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_row RECORD;
    version_row RECORD;
BEGIN
    SELECT p."periodStartDate", p."periodDays" INTO plan_row
    FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF TG_OP = 'UPDATE' AND (NEW."id" <> OLD."id" OR NEW."planId" <> OLD."planId" OR NEW."accountId" <> OLD."accountId") THEN
        RAISE EXCEPTION 'The identity of a plan meal cannot change' USING ERRCODE = '23000';
    END IF;
    IF NEW."mealDate" < plan_row."periodStartDate" OR NEW."mealDate" > plan_row."periodStartDate" + (plan_row."periodDays" - 1) THEN
        RAISE EXCEPTION 'The date of a meal must lie inside the period of its plan' USING ERRCODE = '23000';
    END IF;
    IF TG_OP = 'INSERT' OR NEW."recipeVersionId" <> OLD."recipeVersionId" OR NEW."mealType" <> OLD."mealType" THEN
        SELECT rv."status", rv."mealType" INTO version_row FROM "recipe_version" rv WHERE rv."id" = NEW."recipeVersionId";
        IF version_row."status" IS DISTINCT FROM 'PUBLISHED' THEN
            RAISE EXCEPTION 'A plan meal needs a published recipe version' USING ERRCODE = '23000';
        END IF;
        IF version_row."mealType" <> NEW."mealType" THEN
            RAISE EXCEPTION 'The meal type of a plan meal must match its recipe version' USING ERRCODE = '23000';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_meal_participant_portion_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF TG_OP = 'UPDATE' AND (NEW."planMealId" <> OLD."planMealId" OR NEW."planId" <> OLD."planId" OR NEW."personId" <> OLD."personId") THEN
        RAISE EXCEPTION 'The identity of a meal portion cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_shopping_mark_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF TG_OP = 'UPDATE' AND (NEW."planId" <> OLD."planId" OR NEW."accountId" <> OLD."accountId" OR NEW."foodKey" <> OLD."foodKey" OR NEW."form" <> OLD."form") THEN
        RAISE EXCEPTION 'The identity of a shopping mark cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_shopping_manual_item_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF TG_OP = 'UPDATE' AND (NEW."planId" <> OLD."planId" OR NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId") THEN
        RAISE EXCEPTION 'The identity of a manual shopping item cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

ALTER TABLE "meal_plan" DROP CONSTRAINT "meal_plan_archived_at";
ALTER TABLE "meal_plan" DROP COLUMN "archivedAt";

DROP FUNCTION plan_status_move_allowed("PlanStatus", "PlanStatus");

CREATE TYPE "PlanStatus_new" AS ENUM ('DRAFT', 'SAVED', 'ACTIVE');
ALTER TABLE "meal_plan" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "meal_plan" ALTER COLUMN "status" TYPE "PlanStatus_new" USING ("status"::text::"PlanStatus_new");
ALTER TYPE "PlanStatus" RENAME TO "PlanStatus_old";
ALTER TYPE "PlanStatus_new" RENAME TO "PlanStatus";
DROP TYPE "PlanStatus_old";
ALTER TABLE "meal_plan" ALTER COLUMN "status" SET DEFAULT 'DRAFT';

CREATE FUNCTION plan_status_move_allowed(old_status "PlanStatus", new_status "PlanStatus") RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE old_status
        WHEN 'DRAFT' THEN new_status IN ('DRAFT', 'SAVED')
        WHEN 'SAVED' THEN new_status IN ('SAVED', 'ACTIVE')
        ELSE new_status = 'ACTIVE'
    END
$$;

COMMIT;
