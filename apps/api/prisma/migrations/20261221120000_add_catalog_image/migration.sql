-- CreateTable
CREATE TABLE "catalog_image" (
    "id" UUID NOT NULL,
    "recipeVersionId" UUID,
    "foodKey" TEXT,
    "foodRevision" INTEGER,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalog_image_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "catalog_image_objectKey_key" ON "catalog_image"("objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_image_recipeVersionId_width_key" ON "catalog_image"("recipeVersionId", "width");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_image_foodKey_foodRevision_width_key" ON "catalog_image"("foodKey", "foodRevision", "width");

-- AddForeignKey
ALTER TABLE "catalog_image" ADD CONSTRAINT "catalog_image_recipeVersionId_fkey" FOREIGN KEY ("recipeVersionId") REFERENCES "recipe_version"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "catalog_image" ADD CONSTRAINT "catalog_image_foodKey_foodRevision_fkey" FOREIGN KEY ("foodKey", "foodRevision") REFERENCES "food_item"("foodKey", "revision") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "catalog_image"
    ADD CONSTRAINT "catalog_image_one_owner" CHECK (
        ("recipeVersionId" IS NOT NULL AND "foodKey" IS NULL AND "foodRevision" IS NULL)
        OR ("recipeVersionId" IS NULL AND "foodKey" IS NOT NULL AND "foodRevision" IS NOT NULL)
    ),
    ADD CONSTRAINT "catalog_image_dimensions" CHECK ("width" BETWEEN 1 AND 4096 AND "height" BETWEEN 1 AND 4096),
    ADD CONSTRAINT "catalog_image_byte_size" CHECK ("byteSize" BETWEEN 1 AND 5242880),
    ADD CONSTRAINT "catalog_image_content_type" CHECK ("contentType" IN ('image/webp')),
    ADD CONSTRAINT "catalog_image_sha256" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "catalog_image_object_key" CHECK ("objectKey" ~ '^catalog/v1/(recipes|foods)/[a-z0-9-]+/[0-9]+/[0-9a-f]{64}-[0-9]+\.webp$');
