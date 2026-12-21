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
  const unverifiedFoodsOf = new Map<string, Set<string>>()
  for (const { recipeVersionId, foodKey } of lines) {
    const known = unverifiedFoodsOf.get(recipeVersionId) ?? new Set<string>()
    unverifiedFoodsOf.set(recipeVersionId, known.add(foodKey))
  }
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
      const onlyUnverified = [...recipeVersionIds].filter(
        (recipeVersionId) => unverifiedFoodsOf.get(recipeVersionId)?.size === 1,
      )
      return {
        foodKey,
        foodRevision: revision,
        name,
        recipeCount: recipeVersionIds.size,
        onlyUnverifiedCount: onlyUnverified.length,
        images,
      }
    })
    .filter(({ recipeCount }) => recipeCount > 0)
    .sort(
      (first, second) =>
        second.recipeCount - first.recipeCount ||
        first.foodKey.localeCompare(second.foodKey, 'en'),
    )
}
