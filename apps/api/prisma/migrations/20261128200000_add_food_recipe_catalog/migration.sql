-- CreateEnum
CREATE TYPE "FoodForm" AS ENUM ('RAW', 'COOKED', 'DRIED', 'CANNED_DRAINED', 'CANNED_WITH_LIQUID', 'FROZEN', 'READY');

-- CreateEnum
CREATE TYPE "CatalogStatus" AS ENUM ('DRAFT', 'REVIEWED', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "RetiredReason" AS ENUM ('SUPERSEDED', 'QUALITY', 'LICENSE', 'SAFETY_DEFECT');

-- CreateEnum
CREATE TYPE "FoodSourceKind" AS ENUM ('USDA_FDC', 'LABEL', 'DERIVED');

-- CreateEnum
CREATE TYPE "AllergenKnowledge" AS ENUM ('KNOWN', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AllergenEvidence" AS ENUM ('INHERENT', 'FORMULATION', 'LABEL');

-- CreateEnum
CREATE TYPE "UnknownAllergenReason" AS ENUM ('BRAND_DEPENDENT', 'DATA_GAP');

-- CreateEnum
CREATE TYPE "GlutenStatus" AS ENUM ('NOT_ASSESSED', 'KNOWN', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "GlutenSource" AS ENUM ('WHEAT', 'BARLEY', 'RYE', 'TRITICALE', 'OATS');

-- CreateEnum
CREATE TYPE "UnitWeightStatus" AS ENUM ('PENDING_SOURCE', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "RecipeKind" AS ENUM ('DISH', 'COMPONENT');

-- CreateEnum
CREATE TYPE "MealType" AS ENUM ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK');

-- CreateEnum
CREATE TYPE "IngredientRole" AS ENUM ('MAIN', 'SIDE', 'SAUCE', 'SEASONING', 'FAT', 'GARNISH');

-- CreateEnum
CREATE TYPE "StepPhase" AS ENUM ('PREP', 'COOK', 'REST', 'SERVE');

-- CreateEnum
CREATE TYPE "SwapStatus" AS ENUM ('PROPOSED', 'VERIFIED');

-- CreateTable
CREATE TABLE "food" (
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "food_item" (
    "foodKey" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'DRAFT',
    "form" "FoodForm" NOT NULL,
    "foodGroup" TEXT NOT NULL,
    "kcalPer100g" DECIMAL(7,3),
    "kcalDerivation" TEXT,
    "kcalSamples" INTEGER,
    "proteinGPer100g" DECIMAL(7,3),
    "proteinDerivation" TEXT,
    "proteinSamples" INTEGER,
    "fatGPer100g" DECIMAL(7,3),
    "fatDerivation" TEXT,
    "fatSamples" INTEGER,
    "carbsGPer100g" DECIMAL(7,3),
    "carbsDerivation" TEXT,
    "carbsSamples" INTEGER,
    "sourceKind" "FoodSourceKind" NOT NULL,
    "sourceExternalId" TEXT,
    "sourceDataType" TEXT,
    "sourceRelease" TEXT,
    "sourceDescription" TEXT NOT NULL,
    "sourceRetrievedAt" DATE NOT NULL,
    "sourceUrl" TEXT,
    "allergenKnowledge" "AllergenKnowledge" NOT NULL,
    "allergenEvidence" "AllergenEvidence",
    "unknownReason" "UnknownAllergenReason",
    "allergens" "AllergenCode"[],
    "mayContain" "AllergenCode"[],
    "otherAllergenLabels" TEXT[],
    "possibleAllergens" JSONB NOT NULL DEFAULT '[]',
    "glutenStatus" "GlutenStatus" NOT NULL DEFAULT 'NOT_ASSESSED',
    "glutenSources" "GlutenSource"[],
    "densityGPerMl" DECIMAL(6,3),
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMPTZ(3),
    "retiredAt" TIMESTAMPTZ(3),
    "retiredReason" "RetiredReason",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "food_item_pkey" PRIMARY KEY ("foodKey","revision")
);

-- CreateTable
CREATE TABLE "food_alias" (
    "id" UUID NOT NULL,
    "foodKey" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "normalizedKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_alias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_unit_weight" (
    "id" UUID NOT NULL,
    "foodKey" TEXT NOT NULL,
    "foodRevision" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "gramsPerUnit" DECIMAL(8,3),
    "approximate" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "status" "UnitWeightStatus" NOT NULL,

    CONSTRAINT "food_unit_weight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "RecipeKind" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_version" (
    "id" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'DRAFT',
    "mealType" "MealType" NOT NULL,
    "cuisine" TEXT NOT NULL,
    "difficulty" SMALLINT NOT NULL,
    "servings" SMALLINT NOT NULL,
    "activeMinutes" INTEGER NOT NULL,
    "unattendedMinutes" INTEGER NOT NULL,
    "totalMinutes" INTEGER NOT NULL,
    "isVegetarian" BOOLEAN NOT NULL,
    "isVegan" BOOLEAN NOT NULL,
    "containsAllergens" "AllergenCode"[],
    "mayContainAllergens" "AllergenCode"[],
    "possibleAllergens" "AllergenCode"[],
    "compositionUnverified" BOOLEAN NOT NULL,
    "computed" JSONB,
    "inputHash" TEXT,
    "origin" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMPTZ(3),
    "kitchenTestedAt" TIMESTAMPTZ(3),
    "testedBy" TEXT,
    "retiredAt" TIMESTAMPTZ(3),
    "retiredReason" "RetiredReason",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "recipe_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_component" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "recipe_component_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_ingredient" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "localId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "foodKey" TEXT NOT NULL,
    "foodRevision" INTEGER NOT NULL,
    "grams" DECIMAL(8,2) NOT NULL,
    "form" "FoodForm" NOT NULL,
    "yieldFactor" DECIMAL(6,3),
    "yieldBasis" TEXT,
    "role" "IngredientRole" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "componentId" UUID,
    "displayAmount" DECIMAL(8,3),
    "displayUnit" TEXT,

    CONSTRAINT "recipe_ingredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_swap" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "ingredientId" UUID NOT NULL,
    "toFoodKey" TEXT NOT NULL,
    "toFoodRevision" INTEGER NOT NULL,
    "ratio" DECIMAL(6,3) NOT NULL,
    "status" "SwapStatus" NOT NULL DEFAULT 'PROPOSED',

    CONSTRAINT "recipe_swap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_step" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "localId" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "phase" "StepPhase" NOT NULL,
    "attended" BOOLEAN NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "after" TEXT[],
    "uses" TEXT[],
    "ingredientIds" TEXT[],

    CONSTRAINT "recipe_step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_translation" (
    "recipeVersionId" UUID NOT NULL,
    "language" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,

    CONSTRAINT "recipe_translation_pkey" PRIMARY KEY ("recipeVersionId","language")
);

-- CreateTable
CREATE TABLE "recipe_step_translation" (
    "recipeStepId" UUID NOT NULL,
    "language" TEXT NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "recipe_step_translation_pkey" PRIMARY KEY ("recipeStepId","language")
);

-- CreateTable
CREATE TABLE "recipe_safety" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "ingredientId" UUID NOT NULL,
    "productClass" TEXT NOT NULL,
    "minInternalTempF" SMALLINT NOT NULL,
    "restMinutes" SMALLINT NOT NULL DEFAULT 0,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "sourceRetrievedAt" DATE NOT NULL,

    CONSTRAINT "recipe_safety_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_blocker" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recipe_blocker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "component_yield" (
    "recipeVersionId" UUID NOT NULL,
    "finishedMassG" DECIMAL(9,2) NOT NULL,
    "derivedFoodKey" TEXT NOT NULL,

    CONSTRAINT "component_yield_pkey" PRIMARY KEY ("recipeVersionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "food_alias_language_normalizedKey_foodKey_key" ON "food_alias"("language", "normalizedKey", "foodKey");

-- CreateIndex
CREATE UNIQUE INDEX "food_unit_weight_foodKey_foodRevision_unit_key" ON "food_unit_weight"("foodKey", "foodRevision", "unit");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_slug_key" ON "recipe"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_version_recipeId_version_key" ON "recipe_version"("recipeId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_component_recipeVersionId_key_key" ON "recipe_component"("recipeVersionId", "key");

-- CreateIndex
CREATE INDEX "recipe_ingredient_foodKey_foodRevision_idx" ON "recipe_ingredient"("foodKey", "foodRevision");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_ingredient_recipeVersionId_localId_key" ON "recipe_ingredient"("recipeVersionId", "localId");

-- CreateIndex
CREATE INDEX "recipe_swap_recipeVersionId_idx" ON "recipe_swap"("recipeVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_swap_ingredientId_toFoodKey_toFoodRevision_key" ON "recipe_swap"("ingredientId", "toFoodKey", "toFoodRevision");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_step_recipeVersionId_localId_key" ON "recipe_step"("recipeVersionId", "localId");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_step_recipeVersionId_n_key" ON "recipe_step"("recipeVersionId", "n");

-- CreateIndex
CREATE INDEX "recipe_safety_recipeVersionId_idx" ON "recipe_safety"("recipeVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_safety_ingredientId_key" ON "recipe_safety"("ingredientId");

-- CreateIndex
CREATE INDEX "recipe_blocker_recipeVersionId_idx" ON "recipe_blocker"("recipeVersionId");

-- AddForeignKey
ALTER TABLE "food_item" ADD CONSTRAINT "food_item_foodKey_fkey" FOREIGN KEY ("foodKey") REFERENCES "food"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_alias" ADD CONSTRAINT "food_alias_foodKey_fkey" FOREIGN KEY ("foodKey") REFERENCES "food"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_unit_weight" ADD CONSTRAINT "food_unit_weight_foodKey_foodRevision_fkey" FOREIGN KEY ("foodKey", "foodRevision") REFERENCES "food_item"("foodKey", "revision") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_version" ADD CONSTRAINT "recipe_version_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_component" ADD CONSTRAINT "recipe_component_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_foodKey_foodRevision_fkey" FOREIGN KEY ("foodKey", "foodRevision") REFERENCES "food_item"("foodKey", "revision") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "recipe_component"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_swap" ADD CONSTRAINT "recipe_swap_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_swap" ADD CONSTRAINT "recipe_swap_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "recipe_ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_swap" ADD CONSTRAINT "recipe_swap_toFoodKey_toFoodRevision_fkey" FOREIGN KEY ("toFoodKey", "toFoodRevision") REFERENCES "food_item"("foodKey", "revision") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_step" ADD CONSTRAINT "recipe_step_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_translation" ADD CONSTRAINT "recipe_translation_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_step_translation" ADD CONSTRAINT "recipe_step_translation_recipeStepId_fkey" FOREIGN KEY ("recipeStepId") REFERENCES "recipe_step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_safety" ADD CONSTRAINT "recipe_safety_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_safety" ADD CONSTRAINT "recipe_safety_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "recipe_ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_blocker" ADD CONSTRAINT "recipe_blocker_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "component_yield" ADD CONSTRAINT "component_yield_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "component_yield" ADD CONSTRAINT "component_yield_derivedFoodKey_fkey" FOREIGN KEY ("derivedFoodKey") REFERENCES "food"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION possible_allergens_valid(possible jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT jsonb_typeof(possible) = 'array'
        AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(possible) AS item
            WHERE CASE
                WHEN jsonb_typeof(item) <> 'object' THEN true
                ELSE (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(item) AS key) IS DISTINCT FROM ARRAY['basis', 'code']
                    OR jsonb_typeof(item -> 'code') <> 'string'
                    OR jsonb_typeof(item -> 'basis') <> 'string'
                    OR (item ->> 'code') NOT IN ('MILK', 'EGG', 'FISH', 'CRUSTACEAN_SHELLFISH', 'MOLLUSC', 'TREE_NUT', 'PEANUT', 'WHEAT', 'SOY', 'SESAME', 'MUSTARD', 'SULPHITES', 'OTHER')
                    OR (item ->> 'basis') NOT IN ('TYPICAL_FORMULATION', 'INGREDIENT_NAME', 'SIMILAR_PRODUCT')
            END
        )
        AND (SELECT count(*) = count(DISTINCT item ->> 'code') FROM jsonb_array_elements(possible) AS item)
$$;

ALTER TABLE "food" ADD CONSTRAINT "food_key_format" CHECK ("key" ~ '^food:[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)*$');

ALTER TABLE "food_item"
    ADD CONSTRAINT "food_item_revision_positive" CHECK ("revision" >= 1),
    ADD CONSTRAINT "food_item_texts_not_empty" CHECK (btrim("foodGroup") <> '' AND btrim("sourceDescription") <> ''),
    ADD CONSTRAINT "food_item_nutrient_ranges" CHECK (
        ("kcalPer100g" IS NULL OR "kcalPer100g" BETWEEN 0 AND 900)
        AND ("proteinGPer100g" IS NULL OR "proteinGPer100g" BETWEEN 0 AND 100)
        AND ("fatGPer100g" IS NULL OR "fatGPer100g" BETWEEN 0 AND 100)
        AND ("carbsGPer100g" IS NULL OR "carbsGPer100g" BETWEEN 0 AND 100)
        AND COALESCE("proteinGPer100g", 0) + COALESCE("fatGPer100g", 0) + COALESCE("carbsGPer100g", 0) <= 101
    ),
    ADD CONSTRAINT "food_item_nutrient_provenance" CHECK (
        ("kcalSamples" IS NULL OR "kcalSamples" > 0)
        AND ("proteinSamples" IS NULL OR "proteinSamples" > 0)
        AND ("fatSamples" IS NULL OR "fatSamples" > 0)
        AND ("carbsSamples" IS NULL OR "carbsSamples" > 0)
        AND ("kcalDerivation" IS NULL OR btrim("kcalDerivation") <> '')
        AND ("proteinDerivation" IS NULL OR btrim("proteinDerivation") <> '')
        AND ("fatDerivation" IS NULL OR btrim("fatDerivation") <> '')
        AND ("carbsDerivation" IS NULL OR btrim("carbsDerivation") <> '')
    ),
    ADD CONSTRAINT "food_item_usda_source_complete" CHECK (
        "sourceKind" <> 'USDA_FDC' OR ("sourceExternalId" IS NOT NULL AND "sourceDataType" IS NOT NULL AND "sourceRelease" IS NOT NULL)
    ),
    ADD CONSTRAINT "food_item_allergen_knowledge" CHECK (
        CASE "allergenKnowledge"
            WHEN 'KNOWN' THEN "allergenEvidence" IS NOT NULL AND "unknownReason" IS NULL AND "possibleAllergens" = '[]'::jsonb
            ELSE "unknownReason" IS NOT NULL AND "allergenEvidence" IS NULL
                AND cardinality("allergens") = 0 AND cardinality("mayContain") = 0 AND cardinality("otherAllergenLabels") = 0
        END
    ),
    ADD CONSTRAINT "food_item_possible_allergens_valid" CHECK (possible_allergens_valid("possibleAllergens")),
    ADD CONSTRAINT "food_item_gluten_sources" CHECK ("glutenStatus" <> 'NOT_ASSESSED' OR cardinality("glutenSources") = 0),
    ADD CONSTRAINT "food_item_density_positive" CHECK ("densityGPerMl" IS NULL OR "densityGPerMl" > 0),
    ADD CONSTRAINT "food_item_retirement" CHECK (
        ("status" = 'RETIRED') = ("retiredAt" IS NOT NULL) AND ("retiredAt" IS NULL) = ("retiredReason" IS NULL)
    ),
    ADD CONSTRAINT "food_item_review" CHECK ("status" = 'DRAFT' OR ("reviewedAt" IS NOT NULL AND "reviewedBy" IS NOT NULL));

ALTER TABLE "food_alias"
    ADD CONSTRAINT "food_alias_language_format" CHECK ("language" ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    ADD CONSTRAINT "food_alias_texts_not_empty" CHECK (btrim("term") <> '' AND btrim("normalizedKey") <> '');

ALTER TABLE "food_unit_weight"
    ADD CONSTRAINT "food_unit_weight_unit_not_empty" CHECK (btrim("unit") <> ''),
    ADD CONSTRAINT "food_unit_weight_status_matches_grams" CHECK (
        CASE "status"
            WHEN 'CONFIRMED' THEN "gramsPerUnit" > 0 AND "source" IS NOT NULL AND btrim("source") <> ''
            ELSE "gramsPerUnit" IS NULL
        END
    );

ALTER TABLE "recipe" ADD CONSTRAINT "recipe_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

ALTER TABLE "recipe_version"
    ADD CONSTRAINT "recipe_version_number_positive" CHECK ("version" >= 1),
    ADD CONSTRAINT "recipe_version_ranges" CHECK ("difficulty" BETWEEN 1 AND 3 AND "servings" BETWEEN 1 AND 24),
    ADD CONSTRAINT "recipe_version_times" CHECK (
        "activeMinutes" >= 0 AND "unattendedMinutes" >= 0
        AND "totalMinutes" >= "activeMinutes" AND "totalMinutes" <= "activeMinutes" + "unattendedMinutes"
    ),
    ADD CONSTRAINT "recipe_version_texts_not_empty" CHECK (btrim("cuisine") <> '' AND btrim("origin") <> ''),
    ADD CONSTRAINT "recipe_version_vegan_is_vegetarian" CHECK (NOT "isVegan" OR "isVegetarian"),
    ADD CONSTRAINT "recipe_version_retirement" CHECK (
        ("status" = 'RETIRED') = ("retiredAt" IS NOT NULL) AND ("retiredAt" IS NULL) = ("retiredReason" IS NULL)
    ),
    ADD CONSTRAINT "recipe_version_review" CHECK (
        "status" = 'DRAFT' OR ("reviewedAt" IS NOT NULL AND "reviewedBy" IS NOT NULL AND "computed" IS NOT NULL AND "inputHash" IS NOT NULL)
    ),
    ADD CONSTRAINT "recipe_version_kitchen_test" CHECK (("kitchenTestedAt" IS NULL) = ("testedBy" IS NULL));

CREATE UNIQUE INDEX "recipe_version_one_published_per_recipe" ON "recipe_version" ("recipeId") WHERE "status" = 'PUBLISHED';

ALTER TABLE "recipe_component"
    ADD CONSTRAINT "recipe_component_key_format" CHECK ("key" ~ '^[a-z0-9][a-z0-9_-]*$'),
    ADD CONSTRAINT "recipe_component_position" CHECK ("position" >= 0);

ALTER TABLE "recipe_ingredient"
    ADD CONSTRAINT "recipe_ingredient_local_id_format" CHECK ("localId" ~ '^[a-z0-9][a-z0-9_-]*$'),
    ADD CONSTRAINT "recipe_ingredient_position" CHECK ("position" >= 0),
    ADD CONSTRAINT "recipe_ingredient_grams_range" CHECK ("grams" BETWEEN 0 AND 5000),
    ADD CONSTRAINT "recipe_ingredient_yield" CHECK (
        ("yieldFactor" IS NULL) = ("yieldBasis" IS NULL)
        AND ("yieldFactor" IS NULL OR ("yieldFactor" BETWEEN 0.05 AND 10 AND "form" = 'RAW' AND btrim("yieldBasis") <> ''))
    ),
    ADD CONSTRAINT "recipe_ingredient_display" CHECK (
        ("displayAmount" IS NULL) = ("displayUnit" IS NULL) AND ("displayAmount" IS NULL OR "displayAmount" > 0)
    );

ALTER TABLE "recipe_swap" ADD CONSTRAINT "recipe_swap_ratio_range" CHECK ("ratio" > 0 AND "ratio" <= 10);

ALTER TABLE "recipe_step"
    ADD CONSTRAINT "recipe_step_local_id_format" CHECK ("localId" ~ '^[a-z0-9][a-z0-9_-]*$'),
    ADD CONSTRAINT "recipe_step_number_positive" CHECK ("n" >= 1),
    ADD CONSTRAINT "recipe_step_duration_range" CHECK ("durationMinutes" BETWEEN 0 AND 1440);

ALTER TABLE "recipe_translation"
    ADD CONSTRAINT "recipe_translation_language_format" CHECK ("language" ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    ADD CONSTRAINT "recipe_translation_texts_not_empty" CHECK (btrim("title") <> '' AND btrim("summary") <> '');

ALTER TABLE "recipe_step_translation"
    ADD CONSTRAINT "recipe_step_translation_language_format" CHECK ("language" ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    ADD CONSTRAINT "recipe_step_translation_text_not_empty" CHECK (btrim("text") <> '');

ALTER TABLE "recipe_safety"
    ADD CONSTRAINT "recipe_safety_temperature_range" CHECK ("minInternalTempF" BETWEEN 100 AND 212),
    ADD CONSTRAINT "recipe_safety_rest_range" CHECK ("restMinutes" BETWEEN 0 AND 60),
    ADD CONSTRAINT "recipe_safety_texts_not_empty" CHECK (btrim("productClass") <> '' AND btrim("sourceName") <> '');

ALTER TABLE "recipe_blocker" ADD CONSTRAINT "recipe_blocker_code_not_empty" CHECK (btrim("code") <> '');

ALTER TABLE "component_yield" ADD CONSTRAINT "component_yield_mass_range" CHECK ("finishedMassG" > 0 AND "finishedMassG" <= 100000);

CREATE FUNCTION catalog_status_rank(status "CatalogStatus") RETURNS integer
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE status WHEN 'DRAFT' THEN 0 WHEN 'REVIEWED' THEN 1 WHEN 'PUBLISHED' THEN 2 ELSE 3 END
$$;

CREATE FUNCTION catalog_status_move_allowed(old_status "CatalogStatus", new_status "CatalogStatus") RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT catalog_status_rank(new_status) - catalog_status_rank(old_status) IN (0, 1)
        OR (old_status = 'REVIEWED' AND new_status = 'RETIRED')
$$;

CREATE FUNCTION guard_catalog_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD."status" <> 'DRAFT' THEN
            RAISE EXCEPTION 'A % row that has left DRAFT cannot be deleted', TG_TABLE_NAME USING ERRCODE = '23000';
        END IF;
        RETURN OLD;
    END IF;

    IF NOT catalog_status_move_allowed(OLD."status", NEW."status") THEN
        RAISE EXCEPTION 'The status of a % row can only move forward', TG_TABLE_NAME USING ERRCODE = '23000';
    END IF;
    IF OLD."status" = 'DRAFT' THEN
        RETURN NEW;
    END IF;
    IF (to_jsonb(NEW) - TG_ARGV) IS DISTINCT FROM (to_jsonb(OLD) - TG_ARGV) THEN
        RAISE EXCEPTION 'The content of a % row that has left DRAFT cannot change; create a new revision', TG_TABLE_NAME USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "food_item_guard" BEFORE UPDATE OR DELETE ON "food_item"
    FOR EACH ROW EXECUTE FUNCTION guard_catalog_row('status', 'reviewedBy', 'reviewedAt', 'retiredAt', 'retiredReason', 'updatedAt');

CREATE TRIGGER "recipe_version_guard" BEFORE UPDATE OR DELETE ON "recipe_version"
    FOR EACH ROW EXECUTE FUNCTION guard_catalog_row('status', 'reviewedBy', 'reviewedAt', 'kitchenTestedAt', 'testedBy', 'retiredAt', 'retiredReason', 'updatedAt');

CREATE FUNCTION recipe_child_parent_status(child jsonb) RETURNS "CatalogStatus"
LANGUAGE sql STABLE AS $$
    SELECT rv."status" FROM "recipe_version" rv
    WHERE rv."id" = COALESCE(
        (child ->> 'recipeVersionId')::uuid,
        (SELECT step."recipeVersionId" FROM "recipe_step" step WHERE step."id" = (child ->> 'recipeStepId')::uuid)
    )
$$;

CREATE FUNCTION guard_recipe_child_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    parent_status "CatalogStatus";
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        parent_status := recipe_child_parent_status(to_jsonb(OLD));
        IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A % row of a recipe version that has left DRAFT cannot change; create a new version', TG_TABLE_NAME USING ERRCODE = '23000';
        END IF;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        parent_status := recipe_child_parent_status(to_jsonb(NEW));
        IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A % row of a recipe version that has left DRAFT cannot change; create a new version', TG_TABLE_NAME USING ERRCODE = '23000';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "recipe_component_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_component" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_ingredient_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_ingredient" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_swap_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_swap" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_step_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_step" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_translation_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_translation" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_step_translation_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_step_translation" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "recipe_safety_guard" BEFORE INSERT OR UPDATE OR DELETE ON "recipe_safety" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();
CREATE TRIGGER "component_yield_guard" BEFORE INSERT OR UPDATE OR DELETE ON "component_yield" FOR EACH ROW EXECUTE FUNCTION guard_recipe_child_row();

CREATE FUNCTION guard_food_unit_weight_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    parent_status "CatalogStatus";
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        SELECT fi."status" INTO parent_status FROM "food_item" fi WHERE fi."foodKey" = OLD."foodKey" AND fi."revision" = OLD."foodRevision";
        IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A unit weight of a food revision that has left DRAFT cannot change; create a new revision' USING ERRCODE = '23000';
        END IF;
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        SELECT fi."status" INTO parent_status FROM "food_item" fi WHERE fi."foodKey" = NEW."foodKey" AND fi."revision" = NEW."foodRevision";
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

CREATE TRIGGER "food_unit_weight_guard" BEFORE INSERT OR UPDATE OR DELETE ON "food_unit_weight" FOR EACH ROW EXECUTE FUNCTION guard_food_unit_weight_row();
