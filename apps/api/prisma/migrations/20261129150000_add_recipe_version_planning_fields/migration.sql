-- CreateEnum
CREATE TYPE "PortioningMode" AS ENUM ('COMPONENT_BASED', 'WHOLE_DISH');

-- AlterTable
ALTER TABLE "recipe_version" ADD COLUMN     "classification" JSONB,
ADD COLUMN     "familyFriendly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "leftovers" JSONB,
ADD COLUMN     "mealPrep" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "portioningMode" "PortioningMode" NOT NULL DEFAULT 'COMPONENT_BASED',
ADD COLUMN     "servingsMax" SMALLINT NOT NULL DEFAULT 24,
ADD COLUMN     "servingsMin" SMALLINT NOT NULL DEFAULT 1;

ALTER TABLE "recipe_version"
    ALTER COLUMN "portioningMode" DROP DEFAULT,
    ALTER COLUMN "servingsMax" DROP DEFAULT,
    ALTER COLUMN "servingsMin" DROP DEFAULT;

CREATE FUNCTION recipe_classification_valid(classification jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN jsonb_typeof(classification) <> 'object' THEN false
        WHEN (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(classification) AS key)
            IS DISTINCT FROM ARRAY['culinaryFamily', 'flavorBase', 'schemaVersion', 'structure', 'technique'] THEN false
        WHEN classification -> 'schemaVersion' <> '1'::jsonb THEN false
        WHEN jsonb_typeof(classification -> 'technique') <> 'string'
            OR jsonb_typeof(classification -> 'structure') <> 'string'
            OR jsonb_typeof(classification -> 'flavorBase') <> 'string'
            OR jsonb_typeof(classification -> 'culinaryFamily') <> 'string' THEN false
        WHEN (classification ->> 'technique') NOT IN ('NO_COOK', 'SKILLET', 'PAN_SEAR', 'STIR_FRY', 'SIMMER', 'BOIL', 'BRAISE', 'ROAST', 'BAKE', 'SLOW_COOK', 'BLEND') THEN false
        WHEN (classification ->> 'structure') NOT IN ('EGG_DISH', 'PUDDING_OR_OATS', 'BATTER', 'TOAST', 'ONE_PAN', 'WRAP', 'SANDWICH', 'SOUP', 'SALAD', 'BOWL', 'RICE_DISH', 'CURRY', 'TACO', 'PATTY', 'SHEET_PAN', 'PASTA', 'CASSEROLE', 'PLATE', 'PORRIDGE', 'DRINK', 'NOODLE_DISH', 'STEW') THEN false
        ELSE (classification ->> 'flavorBase') ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(classification ->> 'flavorBase') <= 40
            AND (classification ->> 'culinaryFamily') ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(classification ->> 'culinaryFamily') <= 40
    END
$$;

CREATE FUNCTION recipe_leftovers_valid(leftovers jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN jsonb_typeof(leftovers) <> 'object' THEN false
        WHEN (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(leftovers) AS key)
            IS DISTINCT FROM ARRAY['category', 'freezerMonths', 'fridgeDays', 'reheatMinInternalTempF', 'schemaVersion', 'source'] THEN false
        WHEN leftovers -> 'schemaVersion' <> '1'::jsonb THEN false
        WHEN jsonb_typeof(leftovers -> 'category') <> 'string'
            OR jsonb_typeof(leftovers -> 'fridgeDays') <> 'number'
            OR jsonb_typeof(leftovers -> 'reheatMinInternalTempF') <> 'number'
            OR jsonb_typeof(leftovers -> 'freezerMonths') NOT IN ('number', 'null')
            OR jsonb_typeof(leftovers -> 'source') <> 'object' THEN false
        WHEN (leftovers ->> 'fridgeDays') !~ '^[0-9]{1,3}$'
            OR (leftovers ->> 'reheatMinInternalTempF') !~ '^[0-9]{1,3}$'
            OR (jsonb_typeof(leftovers -> 'freezerMonths') = 'number' AND (leftovers ->> 'freezerMonths') !~ '^[0-9]{1,3}$') THEN false
        WHEN (leftovers ->> 'reheatMinInternalTempF')::integer < 165 THEN false
        WHEN (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(leftovers -> 'source') AS key)
            IS DISTINCT FROM ARRAY['name', 'retrievedOn', 'url'] THEN false
        WHEN jsonb_typeof(leftovers -> 'source' -> 'name') <> 'string'
            OR jsonb_typeof(leftovers -> 'source' -> 'url') <> 'string'
            OR jsonb_typeof(leftovers -> 'source' -> 'retrievedOn') <> 'string' THEN false
        WHEN btrim(leftovers -> 'source' ->> 'name') = ''
            OR (leftovers -> 'source' ->> 'url') !~ '^https://[^ ]+$'
            OR (leftovers -> 'source' ->> 'retrievedOn') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN false
        ELSE EXISTS (
            SELECT 1
            FROM (VALUES
                ('GENERAL_LEFTOVERS', 3, 4, 3, 4),
                ('COOKED_MEAT_POULTRY', 3, 4, 2, 6),
                ('SOUP_STEW', 3, 4, 2, 3),
                ('EGG_CASSEROLE', 3, 4, 2, 3),
                ('QUICHE', 3, 5, 2, 3),
                ('COOKED_SALAD', 3, 4, NULL, NULL),
                ('HARD_COOKED_EGGS', 7, 7, NULL, NULL),
                ('PIZZA', 3, 4, 1, 2),
                ('CHICKEN_NUGGETS_PATTIES', 3, 4, 1, 3)
            ) AS registry (category, fridge_min, fridge_max, freezer_min, freezer_max)
            WHERE registry.category = leftovers ->> 'category'
                AND (leftovers ->> 'fridgeDays')::integer BETWEEN registry.fridge_min AND registry.fridge_max
                AND (
                    (registry.freezer_min IS NULL AND jsonb_typeof(leftovers -> 'freezerMonths') = 'null')
                    OR (
                        registry.freezer_min IS NOT NULL
                        AND jsonb_typeof(leftovers -> 'freezerMonths') = 'number'
                        AND (leftovers ->> 'freezerMonths')::integer BETWEEN registry.freezer_min AND registry.freezer_max
                    )
                )
        )
    END
$$;

ALTER TABLE "recipe_version"
    ADD CONSTRAINT "recipe_version_servings_bounds" CHECK (
        "servingsMin" >= 1 AND "servingsMin" <= "servings" AND "servings" <= "servingsMax" AND "servingsMax" <= 24
    ),
    ADD CONSTRAINT "recipe_version_classification_valid" CHECK (
        "classification" IS NULL OR recipe_classification_valid("classification")
    ),
    ADD CONSTRAINT "recipe_version_classification_required" CHECK (
        "status" = 'DRAFT' OR "classification" IS NOT NULL
    ),
    ADD CONSTRAINT "recipe_version_leftovers_valid" CHECK (
        "leftovers" IS NULL OR recipe_leftovers_valid("leftovers")
    ),
    ADD CONSTRAINT "recipe_version_meal_prep_has_leftovers" CHECK (
        NOT "mealPrep" OR "leftovers" IS NOT NULL
    );
