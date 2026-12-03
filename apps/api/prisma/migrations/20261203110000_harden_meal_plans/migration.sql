ALTER TABLE "meal_plan"
    DROP CONSTRAINT "meal_plan_label_length",
    DROP CONSTRAINT "meal_plan_timezone_not_empty",
    DROP CONSTRAINT "meal_plan_config_object";

ALTER TABLE "meal_plan"
    ADD CONSTRAINT "meal_plan_label_length" CHECK ("label" IS NULL OR (btrim("label", E' \t\r\n') <> '' AND char_length("label") <= 80)),
    ADD CONSTRAINT "meal_plan_timezone_not_empty" CHECK (btrim("timezone", E' \t\r\n') <> ''),
    ADD CONSTRAINT "meal_plan_config_object" CHECK (
        jsonb_typeof("config") = 'object'
        AND jsonb_typeof("config" -> 'schemaVersion') = 'number'
        AND COALESCE(("config" ->> 'schemaVersion') ~ '^[1-9][0-9]{0,5}$', false)
    );

CREATE OR REPLACE FUNCTION guard_meal_plan_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId" THEN
        RAISE EXCEPTION 'The id and the owner of a meal plan cannot change' USING ERRCODE = '23000';
    END IF;
    IF NOT plan_status_move_allowed(OLD."status", NEW."status") THEN
        RAISE EXCEPTION 'A meal plan cannot move from % to %', OLD."status", NEW."status" USING ERRCODE = '23000';
    END IF;
    IF OLD."status" = 'ARCHIVED' AND (to_jsonb(NEW) - 'updatedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'updatedAt') THEN
        RAISE EXCEPTION 'An archived meal plan cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION guard_plan_participant_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_status "PlanStatus";
BEGIN
    SELECT owner_plan."status" INTO plan_status FROM "meal_plan" owner_plan WHERE owner_plan."id" = NEW."planId" FOR NO KEY UPDATE;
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
