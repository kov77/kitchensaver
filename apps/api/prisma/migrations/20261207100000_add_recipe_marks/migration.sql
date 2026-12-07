-- CreateTable
CREATE TABLE "favorite_recipe" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_recipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disliked_recipe" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disliked_recipe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "favorite_recipe_accountId_recipeId_key" ON "favorite_recipe"("accountId", "recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "disliked_recipe_accountId_recipeId_key" ON "disliked_recipe"("accountId", "recipeId");

-- AddForeignKey
ALTER TABLE "favorite_recipe" ADD CONSTRAINT "favorite_recipe_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "favorite_recipe" ADD CONSTRAINT "favorite_recipe_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipe"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "disliked_recipe" ADD CONSTRAINT "disliked_recipe_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "disliked_recipe" ADD CONSTRAINT "disliked_recipe_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipe"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


CREATE FUNCTION guard_recipe_mark_row() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    opposite_exists boolean;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId" OR NEW."recipeId" <> OLD."recipeId" THEN
            RAISE EXCEPTION 'The identity of a recipe mark cannot change' USING ERRCODE = '23000';
        END IF;
        RETURN NEW;
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW."accountId"::text || ':' || NEW."recipeId"::text, 0));
    IF NOT EXISTS (
        SELECT 1 FROM "recipe" r
        JOIN "recipe_version" rv ON rv."recipeId" = r."id"
        WHERE r."id" = NEW."recipeId" AND r."kind" = 'DISH' AND rv."status" = 'PUBLISHED'
    ) THEN
        RAISE EXCEPTION 'A recipe mark needs a dish with a published version' USING ERRCODE = '23000';
    END IF;
    IF TG_TABLE_NAME = 'favorite_recipe' THEN
        SELECT EXISTS (SELECT 1 FROM "disliked_recipe" d WHERE d."accountId" = NEW."accountId" AND d."recipeId" = NEW."recipeId") INTO opposite_exists;
    ELSE
        SELECT EXISTS (SELECT 1 FROM "favorite_recipe" f WHERE f."accountId" = NEW."accountId" AND f."recipeId" = NEW."recipeId") INTO opposite_exists;
    END IF;
    IF opposite_exists THEN
        RAISE EXCEPTION 'A recipe cannot be a favorite and not for me at the same time' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "favorite_recipe_guard" BEFORE INSERT OR UPDATE ON "favorite_recipe"
    FOR EACH ROW EXECUTE FUNCTION guard_recipe_mark_row();

CREATE TRIGGER "disliked_recipe_guard" BEFORE INSERT OR UPDATE ON "disliked_recipe"
    FOR EACH ROW EXECUTE FUNCTION guard_recipe_mark_row();
