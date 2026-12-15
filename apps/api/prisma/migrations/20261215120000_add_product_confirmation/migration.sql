-- CreateTable
CREATE TABLE "product_confirmation" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "foodKey" TEXT NOT NULL,
    "foodRevision" INTEGER NOT NULL,
    "productName" TEXT NOT NULL,
    "barcode" TEXT,
    "allergens" "AllergenCode"[] DEFAULT ARRAY[]::"AllergenCode"[],
    "mayContain" "AllergenCode"[] DEFAULT ARRAY[]::"AllergenCode"[],
    "ingredientsText" TEXT NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_confirmation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_confirmation_foodKey_foodRevision_idx" ON "product_confirmation"("foodKey", "foodRevision");

-- CreateIndex
CREATE UNIQUE INDEX "product_confirmation_accountId_foodKey_key" ON "product_confirmation"("accountId", "foodKey");

-- AddForeignKey
ALTER TABLE "product_confirmation" ADD CONSTRAINT "product_confirmation_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_confirmation" ADD CONSTRAINT "product_confirmation_foodKey_foodRevision_fkey" FOREIGN KEY ("foodKey", "foodRevision") REFERENCES "food_item"("foodKey", "revision") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE "product_confirmation"
    ADD CONSTRAINT "product_confirmation_product_name" CHECK (char_length(btrim("productName")) BETWEEN 1 AND 120),
    ADD CONSTRAINT "product_confirmation_ingredients_text" CHECK (char_length(btrim("ingredientsText")) BETWEEN 1 AND 2000),
    ADD CONSTRAINT "product_confirmation_barcode" CHECK ("barcode" IS NULL OR "barcode" ~ '^[0-9]{8,14}$'),
    ADD CONSTRAINT "product_confirmation_declarations" CHECK ("allergens" IS NOT NULL AND "mayContain" IS NOT NULL AND NOT ("allergens" && "mayContain"));

CREATE FUNCTION guard_product_confirmation_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW."id" <> OLD."id" OR NEW."accountId" <> OLD."accountId" OR NEW."foodKey" <> OLD."foodKey" THEN
            RAISE EXCEPTION 'The identity of a product confirmation cannot change' USING ERRCODE = '23000';
        END IF;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM "food_item" fi
        WHERE fi."foodKey" = NEW."foodKey" AND fi."revision" = NEW."foodRevision"
            AND fi."status" IN ('REVIEWED', 'PUBLISHED')
            AND fi."allergenKnowledge" = 'UNKNOWN'
            AND fi."unknownReason" = 'BRAND_DEPENDENT'
    ) THEN
        RAISE EXCEPTION 'A product confirmation needs a reviewed or published food with a brand-dependent allergen status' USING ERRCODE = '23000';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER "product_confirmation_guard" BEFORE INSERT OR UPDATE ON "product_confirmation"
    FOR EACH ROW EXECUTE FUNCTION guard_product_confirmation_row();
