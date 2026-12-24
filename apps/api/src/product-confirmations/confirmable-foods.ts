import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

interface UnverifiedLine {
  recipeVersionId: string
  foodKey: string
  foodRevision: number
}

interface ConfirmableFoodCandidate {
  foodKey: string
  revision: number
  name: string
  images: CatalogImageDto[]
}

export function toConfirmableFoods(
  lines: readonly UnverifiedLine[],
  foods: readonly ConfirmableFoodCandidate[],
) {
  return foods
    .map(({ foodKey, revision, name, images }) => {
      const recipeVersionIds = new Set(
        lines
          .filter(
            (line) =>
              line.foodKey === foodKey && line.foodRevision === revision,
          )
          .map((line) => line.recipeVersionId),
      )
      return {
        food: { foodKey, foodRevision: revision, name, images },
        recipeCount: recipeVersionIds.size,
      }
    })
    .filter(({ recipeCount }) => recipeCount > 0)
    .sort(
      (first, second) =>
        second.recipeCount - first.recipeCount ||
        first.food.foodKey.localeCompare(second.food.foodKey, 'en'),
    )
    .map(({ food }) => food)
}
