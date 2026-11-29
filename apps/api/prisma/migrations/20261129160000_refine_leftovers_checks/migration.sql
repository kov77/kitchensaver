CREATE OR REPLACE FUNCTION recipe_leftovers_valid(leftovers jsonb) RETURNS boolean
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
        WHEN (leftovers ->> 'reheatMinInternalTempF')::integer NOT BETWEEN 165 AND 212 THEN false
        WHEN (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(leftovers -> 'source') AS key)
            IS DISTINCT FROM ARRAY['name', 'retrievedOn', 'url'] THEN false
        WHEN jsonb_typeof(leftovers -> 'source' -> 'name') <> 'string'
            OR jsonb_typeof(leftovers -> 'source' -> 'url') <> 'string'
            OR jsonb_typeof(leftovers -> 'source' -> 'retrievedOn') <> 'string' THEN false
        WHEN btrim(leftovers -> 'source' ->> 'name') = ''
            OR (leftovers -> 'source' ->> 'url') !~ '^https://\S+$'
            OR (leftovers -> 'source' ->> 'retrievedOn') !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN false
        ELSE EXISTS (
            SELECT 1
            FROM (VALUES
                ('GENERAL_LEFTOVERS', 4, 4),
                ('COOKED_MEAT_POULTRY', 4, 6),
                ('SOUP_STEW', 4, 3),
                ('EGG_CASSEROLE', 4, 3),
                ('QUICHE', 5, 3),
                ('COOKED_SALAD', 4, NULL),
                ('HARD_COOKED_EGGS', 7, NULL),
                ('PIZZA', 4, 2),
                ('CHICKEN_NUGGETS_PATTIES', 4, 3)
            ) AS registry (category, fridge_max, freezer_max)
            WHERE registry.category = leftovers ->> 'category'
                AND (leftovers ->> 'fridgeDays')::integer BETWEEN 1 AND registry.fridge_max
                AND (
                    (registry.freezer_max IS NULL AND jsonb_typeof(leftovers -> 'freezerMonths') = 'null')
                    OR (
                        registry.freezer_max IS NOT NULL
                        AND jsonb_typeof(leftovers -> 'freezerMonths') = 'number'
                        AND (leftovers ->> 'freezerMonths')::integer BETWEEN 1 AND registry.freezer_max
                    )
                )
        )
    END
$$;
