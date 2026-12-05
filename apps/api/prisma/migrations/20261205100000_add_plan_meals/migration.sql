-- CreateEnum
CREATE TYPE "PlanMealStatus" AS ENUM ('PLANNED', 'ADJUSTED', 'REPLACED');

-- CreateTable
CREATE TABLE "plan_meal" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "mealDate" DATE NOT NULL,
    "mealType" "MealType" NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "status" "PlanMealStatus" NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "plan_meal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meal_participant_portion" (
    "planMealId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "factor" DECIMAL(4,2) NOT NULL,
    "nutritionTotals" JSONB NOT NULL,
    "engineVersion" SMALLINT NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meal_participant_portion_pkey" PRIMARY KEY ("planMealId","personId")
);

-- CreateIndex
CREATE INDEX "plan_meal_recipeVersionId_idx" ON "plan_meal"("recipeVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_meal_planId_mealDate_mealType_key" ON "plan_meal"("planId", "mealDate", "mealType");

-- CreateIndex
CREATE UNIQUE INDEX "plan_meal_id_planId_key" ON "plan_meal"("id", "planId");

-- CreateIndex
CREATE INDEX "meal_participant_portion_planId_personId_idx" ON "meal_participant_portion"("planId", "personId");

-- AddForeignKey
ALTER TABLE "plan_meal" ADD CONSTRAINT "plan_meal_planId_accountId_fkey" FOREIGN KEY ("planId", "accountId") REFERENCES "meal_plan"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "plan_meal" ADD CONSTRAINT "plan_meal_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "meal_participant_portion" ADD CONSTRAINT "meal_participant_portion_planMealId_planId_fkey" FOREIGN KEY ("planMealId", "planId") REFERENCES "plan_meal"("id", "planId") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "meal_participant_portion" ADD CONSTRAINT "meal_participant_portion_planId_personId_fkey" FOREIGN KEY ("planId", "personId") REFERENCES "plan_participant"("planId", "personId") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "meal_participant_portion"
    ADD CONSTRAINT "meal_participant_portion_factor_range" CHECK ("factor" BETWEEN 0.5 AND 2 AND mod("factor", 0.25) = 0),
    ADD CONSTRAINT "meal_participant_portion_engine_version_positive" CHECK ("engineVersion" >= 1),
    ADD CONSTRAINT "meal_participant_portion_totals_object" CHECK (jsonb_typeof("nutritionTotals") = 'object');

CREATE FUNCTION guard_plan_meal_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_row RECORD;
    version_row RECORD;
BEGIN
    SELECT p."status", p."periodStartDate", p."periodDays" INTO plan_row
    FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF plan_row."status" = 'ARCHIVED' THEN
        RAISE EXCEPTION 'A meal of an archived meal plan cannot be added or changed' USING ERRCODE = '23000';
    END IF;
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

CREATE TRIGGER "plan_meal_guard" BEFORE INSERT OR UPDATE ON "plan_meal"
    FOR EACH ROW EXECUTE FUNCTION guard_plan_meal_row();

CREATE FUNCTION guard_meal_participant_portion_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_status "PlanStatus";
BEGIN
    SELECT p."status" INTO plan_status FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF plan_status = 'ARCHIVED' THEN
        RAISE EXCEPTION 'A portion of an archived meal plan cannot be added or changed' USING ERRCODE = '23000';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW."planMealId" <> OLD."planMealId" OR NEW."planId" <> OLD."planId" OR NEW."personId" <> OLD."personId") THEN
        RAISE EXCEPTION 'The identity of a meal portion cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "meal_participant_portion_guard" BEFORE INSERT OR UPDATE ON "meal_participant_portion"
    FOR EACH ROW EXECUTE FUNCTION guard_meal_participant_portion_row();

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
