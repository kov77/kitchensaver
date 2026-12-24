ALTER TABLE "product_confirmation" ALTER COLUMN "productName" DROP NOT NULL;

ALTER TABLE "product_confirmation"
    DROP CONSTRAINT "product_confirmation_product_name",
    ADD CONSTRAINT "product_confirmation_product_name" CHECK ("productName" IS NULL OR char_length(btrim("productName")) BETWEEN 1 AND 120);
