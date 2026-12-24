import type { RecipeStep } from '@/core/types'

export function photosToShow(
  { images }: Pick<RecipeStep, 'images'>,
  failedUrls: ReadonlySet<string>,
): RecipeStep['images'] {
  return images.some(({ url }) => failedUrls.has(url)) ? [] : images
}
