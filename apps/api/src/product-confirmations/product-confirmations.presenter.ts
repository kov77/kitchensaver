import {
  MILLISECONDS_PER_DAY,
  PRODUCT_CONFIRMATION_VALID_DAYS,
} from '@kitchensaver/nutrition'

import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'
import type { ProductConfirmation } from '../generated/prisma/client.js'
import type { ProductConfirmationDto } from './product-confirmations.dto.js'

export function toProductConfirmation(
  {
    foodKey,
    foodRevision,
    productName,
    barcode,
    allergens,
    mayContain,
    ingredientsText,
    confirmedAt,
  }: ProductConfirmation,
  images: CatalogImageDto[],
): ProductConfirmationDto {
  const expiresAt = new Date(
    confirmedAt.getTime() +
      PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY,
  )
  return {
    foodKey,
    foodRevision,
    productName,
    barcode,
    allergens,
    mayContain,
    ingredientsText,
    confirmedAt: confirmedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    images,
  }
}
