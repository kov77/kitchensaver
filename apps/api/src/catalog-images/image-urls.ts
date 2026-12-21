import type { CatalogImageDto } from './catalog-images.dto.js'

export interface StoredImage {
  objectKey: string
  width: number
  height: number
}

export function toCatalogImages(
  images: readonly StoredImage[],
  baseUrl: string | undefined,
): CatalogImageDto[] {
  if (baseUrl === undefined) return []
  return images.map(({ objectKey, width, height }) => ({
    url: `${baseUrl}/${objectKey}`,
    width,
    height,
  }))
}
