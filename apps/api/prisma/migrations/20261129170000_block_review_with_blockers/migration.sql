CREATE FUNCTION require_no_blockers() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM "recipe_blocker" blocker WHERE blocker."recipeVersionId" = NEW."id") THEN
        RAISE EXCEPTION 'A recipe version with blockers cannot leave DRAFT' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "recipe_version_no_blockers" BEFORE UPDATE OF "status" ON "recipe_version"
    FOR EACH ROW WHEN (OLD."status" = 'DRAFT' AND NEW."status" <> 'DRAFT') EXECUTE FUNCTION require_no_blockers();
