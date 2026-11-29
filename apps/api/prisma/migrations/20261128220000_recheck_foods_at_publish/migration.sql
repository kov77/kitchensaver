DROP TRIGGER "recipe_version_foods_reviewed" ON "recipe_version";

CREATE TRIGGER "recipe_version_foods_reviewed" BEFORE UPDATE OF "status" ON "recipe_version"
    FOR EACH ROW WHEN (NEW."status" IN ('REVIEWED', 'PUBLISHED') AND NEW."status" <> OLD."status") EXECUTE FUNCTION require_reviewed_foods();
