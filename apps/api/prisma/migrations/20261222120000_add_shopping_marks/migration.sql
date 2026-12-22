-- CreateEnum
CREATE TYPE "ShoppingMarkState" AS ENUM ('COLLECTED', 'ALREADY_HAVE', 'EXCLUDED');

-- CreateTable
CREATE TABLE "shopping_mark" (
    "planId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "foodKey" TEXT NOT NULL,
    "form" "FoodForm" NOT NULL,
    "state" "ShoppingMarkState" NOT NULL,
    "requiredG" DECIMAL(9,1) NOT NULL,
    "optionalG" DECIMAL(9,1) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "markedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shopping_mark_pkey" PRIMARY KEY ("planId","foodKey","form")
);

-- CreateTable
CREATE TABLE "shopping_manual_item" (
    "planId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" TEXT,
    "collectedAt" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shopping_manual_item_pkey" PRIMARY KEY ("planId","id")
);

-- CreateIndex
CREATE INDEX "shopping_mark_foodKey_idx" ON "shopping_mark"("foodKey");

-- AddForeignKey
ALTER TABLE "shopping_mark" ADD CONSTRAINT "shopping_mark_planId_accountId_fkey" FOREIGN KEY ("planId", "accountId") REFERENCES "meal_plan"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "shopping_mark" ADD CONSTRAINT "shopping_mark_foodKey_fkey" FOREIGN KEY ("foodKey") REFERENCES "food"("key") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "shopping_manual_item" ADD CONSTRAINT "shopping_manual_item_planId_accountId_fkey" FOREIGN KEY ("planId", "accountId") REFERENCES "meal_plan"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;


ALTER TABLE "shopping_mark"
    ADD CONSTRAINT "shopping_mark_grams_range" CHECK ("requiredG" BETWEEN 0 AND 10000000 AND "optionalG" BETWEEN 0 AND 10000000),
    ADD CONSTRAINT "shopping_mark_revision_positive" CHECK ("revision" >= 1);

ALTER TABLE "shopping_manual_item"
    ADD CONSTRAINT "shopping_manual_item_name" CHECK (char_length(btrim("name")) BETWEEN 1 AND 80),
    ADD CONSTRAINT "shopping_manual_item_quantity" CHECK ("quantity" IS NULL OR char_length(btrim("quantity")) BETWEEN 1 AND 40),
    ADD CONSTRAINT "shopping_manual_item_revision_positive" CHECK ("revision" >= 1);

CREATE FUNCTION guard_shopping_mark_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_status "PlanStatus";
BEGIN
    SELECT p."status" INTO plan_status FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF plan_status = 'ARCHIVED' THEN
        RAISE EXCEPTION 'A shopping mark of an archived meal plan cannot be added or changed' USING ERRCODE = '23000';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW."planId" <> OLD."planId" OR NEW."accountId" <> OLD."accountId" OR NEW."foodKey" <> OLD."foodKey" OR NEW."form" <> OLD."form") THEN
        RAISE EXCEPTION 'The identity of a shopping mark cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "shopping_mark_guard" BEFORE INSERT OR UPDATE ON "shopping_mark"
    FOR EACH ROW EXECUTE FUNCTION guard_shopping_mark_row();

CREATE FUNCTION guard_shopping_manual_item_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    plan_status "PlanStatus";
BEGIN
    SELECT p."status" INTO plan_status FROM "meal_plan" p WHERE p."id" = NEW."planId" FOR NO KEY UPDATE;
    IF plan_status = 'ARCHIVED' THEN
        RAISE EXCEPTION 'A manual shopping item of an archived meal plan cannot be added or changed' USING ERRCODE = '23000';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW."planId" <> OLD."planId" OR NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId") THEN
        RAISE EXCEPTION 'The identity of a manual shopping item cannot change' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "shopping_manual_item_guard" BEFORE INSERT OR UPDATE ON "shopping_manual_item"
    FOR EACH ROW EXECUTE FUNCTION guard_shopping_manual_item_row();
