import type { CatalogStatus } from '../generated/prisma/client.js'

export const FOOD_KEY_MAX_LENGTH = 100

export const PRODUCT_NAME_MAX_LENGTH = 120

export const INGREDIENTS_TEXT_MAX_LENGTH = 2000

export const BARCODE_PATTERN = /^[0-9]{8,14}$/

export const DECLARATION_STATUSES = [
  'CONTAINS',
  'MAY_CONTAIN',
  'ABSENT',
] as const

export const USABLE_FOOD_STATUSES: CatalogStatus[] = ['REVIEWED', 'PUBLISHED']
