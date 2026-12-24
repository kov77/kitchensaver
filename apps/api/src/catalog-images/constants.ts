export const IMAGE_CONTENT_TYPE = 'image/webp'

export const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable'

export const MAX_IMAGE_BYTES = 1024 * 1024

export const CATALOG_IMAGE_SELECT = {
  select: { objectKey: true, width: true, height: true },
  orderBy: { width: 'asc' },
} as const

export const TECHNIQUE_IMAGE_PREFIX = 'catalog/v1/techniques'
