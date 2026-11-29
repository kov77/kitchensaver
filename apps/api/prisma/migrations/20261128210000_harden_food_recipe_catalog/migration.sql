-- DropForeignKey
ALTER TABLE "recipe_ingredient" DROP CONSTRAINT "recipe_ingredient_componentId_fkey";

-- DropForeignKey
ALTER TABLE "recipe_swap" DROP CONSTRAINT "recipe_swap_ingredientId_fkey";

-- DropForeignKey
ALTER TABLE "recipe_safety" DROP CONSTRAINT "recipe_safety_ingredientId_fkey";

-- AlterTable
ALTER TABLE "food_item" ALTER COLUMN "allergens" SET DEFAULT ARRAY[]::"AllergenCode"[],
ALTER COLUMN "mayContain" SET DEFAULT ARRAY[]::"AllergenCode"[],
ALTER COLUMN "otherAllergenLabels" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "glutenSources" SET DEFAULT ARRAY[]::"GlutenSource"[];

-- AlterTable
ALTER TABLE "recipe_version" ALTER COLUMN "containsAllergens" SET DEFAULT ARRAY[]::"AllergenCode"[],
ALTER COLUMN "mayContainAllergens" SET DEFAULT ARRAY[]::"AllergenCode"[],
ALTER COLUMN "possibleAllergens" SET DEFAULT ARRAY[]::"AllergenCode"[];

-- AlterTable
ALTER TABLE "recipe_step" ALTER COLUMN "after" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "uses" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "ingredientIds" SET DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE UNIQUE INDEX "recipe_component_id_recipeVersionId_key" ON "recipe_component"("id", "recipeVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_ingredient_id_recipeVersionId_key" ON "recipe_ingredient"("id", "recipeVersionId");

-- AddForeignKey
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_componentId_recipeVersionId_fkey" FOREIGN KEY ("componentId", "recipeVersionId") REFERENCES "recipe_component"("id", "recipeVersionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_swap" ADD CONSTRAINT "recipe_swap_ingredientId_recipeVersionId_fkey" FOREIGN KEY ("ingredientId", "recipeVersionId") REFERENCES "recipe_ingredient"("id", "recipeVersionId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_safety" ADD CONSTRAINT "recipe_safety_ingredientId_recipeVersionId_fkey" FOREIGN KEY ("ingredientId", "recipeVersionId") REFERENCES "recipe_ingredient"("id", "recipeVersionId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "food_unit_weight" DROP CONSTRAINT "food_unit_weight_status_matches_grams";
ALTER TABLE "food_unit_weight" ADD CONSTRAINT "food_unit_weight_status_matches_grams" CHECK (
    CASE "status"
        WHEN 'CONFIRMED' THEN "gramsPerUnit" IS NOT NULL AND "gramsPerUnit" > 0 AND "source" IS NOT NULL AND btrim("source") <> ''
        ELSE "gramsPerUnit" IS NULL
    END
);

ALTER TABLE "food_item"
    ADD CONSTRAINT "food_item_lists_present" CHECK (
        "allergens" IS NOT NULL AND "mayContain" IS NOT NULL AND "otherAllergenLabels" IS NOT NULL AND "glutenSources" IS NOT NULL
    ),
    ADD CONSTRAINT "food_item_samples_need_value" CHECK (
        ("kcalSamples" IS NULL OR "kcalPer100g" IS NOT NULL)
        AND ("proteinSamples" IS NULL OR "proteinGPer100g" IS NOT NULL)
        AND ("fatSamples" IS NULL OR "fatGPer100g" IS NOT NULL)
        AND ("carbsSamples" IS NULL OR "carbsGPer100g" IS NOT NULL)
    );

ALTER TABLE "recipe_version" ADD CONSTRAINT "recipe_version_lists_present" CHECK (
    "containsAllergens" IS NOT NULL AND "mayContainAllergens" IS NOT NULL AND "possibleAllergens" IS NOT NULL
);

ALTER TABLE "recipe_step" ADD CONSTRAINT "recipe_step_lists_present" CHECK (
    "after" IS NOT NULL AND "uses" IS NOT NULL AND "ingredientIds" IS NOT NULL
);

CREATE OR REPLACE FUNCTION possible_allergens_valid(possible jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN jsonb_typeof(possible) <> 'array' THEN false
        ELSE NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(possible) AS item
            WHERE CASE
                WHEN jsonb_typeof(item) <> 'object' THEN true
                ELSE (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(item) AS key) IS DISTINCT FROM ARRAY['basis', 'code']
                    OR jsonb_typeof(item -> 'code') <> 'string'
                    OR jsonb_typeof(item -> 'basis') <> 'string'
                    OR (item ->> 'code') NOT IN ('MILK', 'EGG', 'FISH', 'CRUSTACEAN_SHELLFISH', 'MOLLUSC', 'TREE_NUT', 'PEANUT', 'WHEAT', 'SOY', 'SESAME', 'MUSTARD', 'SULPHITES', 'OTHER')
                    OR (item ->> 'basis') NOT IN ('TYPICAL_FORMULATION', 'INGREDIENT_NAME', 'SIMILAR_PRODUCT')
            END
        ) AND (SELECT count(*) = count(DISTINCT item ->> 'code') FROM jsonb_array_elements(possible) AS item)
    END
$$;

CREATE OR REPLACE FUNCTION recipe_child_parent_status(child jsonb) RETURNS "CatalogStatus"
LANGUAGE sql VOLATILE AS $$
    SELECT rv."status" FROM "recipe_version" rv
    WHERE rv."id" = COALESCE(
        (child ->> 'recipeVersionId')::uuid,
        (SELECT step."recipeVersionId" FROM "recipe_step" step WHERE step."id" = (child ->> 'recipeStepId')::uuid)
    )
    FOR SHARE OF rv
$$;

CREATE OR REPLACE FUNCTION guard_food_unit_weight_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    parent_status "CatalogStatus";
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        SELECT fi."status" INTO parent_status FROM "food_item" fi
        WHERE fi."foodKey" = OLD."foodKey" AND fi."revision" = OLD."foodRevision" FOR SHARE OF fi;
        IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A unit weight of a food revision that has left DRAFT cannot change; create a new revision' USING ERRCODE = '23000';
        END IF;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        SELECT fi."status" INTO parent_status FROM "food_item" fi
        WHERE fi."foodKey" = NEW."foodKey" AND fi."revision" = NEW."foodRevision" FOR SHARE OF fi;
        IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A unit weight of a food revision that has left DRAFT cannot change; create a new revision' USING ERRCODE = '23000';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION require_draft_on_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."status" <> 'DRAFT' THEN
        RAISE EXCEPTION 'A new % row must start as DRAFT', TG_TABLE_NAME USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "food_item_draft_on_insert" BEFORE INSERT ON "food_item" FOR EACH ROW EXECUTE FUNCTION require_draft_on_insert();
CREATE TRIGGER "recipe_version_draft_on_insert" BEFORE INSERT ON "recipe_version" FOR EACH ROW EXECUTE FUNCTION require_draft_on_insert();

CREATE FUNCTION require_reviewed_foods() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "recipe_ingredient" ri
        JOIN "food_item" fi ON fi."foodKey" = ri."foodKey" AND fi."revision" = ri."foodRevision"
        WHERE ri."recipeVersionId" = NEW."id" AND fi."status" NOT IN ('REVIEWED', 'PUBLISHED')
    ) OR EXISTS (
        SELECT 1 FROM "recipe_swap" rs
        JOIN "food_item" fi ON fi."foodKey" = rs."toFoodKey" AND fi."revision" = rs."toFoodRevision"
        WHERE rs."recipeVersionId" = NEW."id" AND fi."status" NOT IN ('REVIEWED', 'PUBLISHED')
    ) THEN
        RAISE EXCEPTION 'A recipe version can only leave DRAFT when every food it uses is reviewed or published' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "recipe_version_foods_reviewed" BEFORE UPDATE OF "status" ON "recipe_version"
    FOR EACH ROW WHEN (OLD."status" = 'DRAFT' AND NEW."status" <> 'DRAFT') EXECUTE FUNCTION require_reviewed_foods();
