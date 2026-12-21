import type { Prisma } from '../generated/prisma/client.js'
import type { RECIPE_MARK_SELECT } from './constants.js'
import type { RecipeMarkDto } from './recipe-marks.dto.js'
import { toCatalogImages } from '../catalog-images/image-urls.js'

export type RecipeMarkRow = Prisma.FavoriteRecipeGetPayload<{
  select: typeof RECIPE_MARK_SELECT
}>

export function toRecipeMark(
  { createdAt, recipe }: RecipeMarkRow,
  imageBaseUrl: string | undefined,
): RecipeMarkDto | null {
  const [version] = recipe.versions
  if (!version) return null
  const [translation] = version.translations
  return {
    recipeId: recipe.id,
    recipeVersionId: version.id,
    slug: recipe.slug,
    title: translation?.title ?? recipe.slug,
    summary: translation?.summary ?? '',
    mealType: version.mealType,
    cuisine: version.cuisine,
    difficulty: version.difficulty,
    totalMinutes: version.totalMinutes,
    activeMinutes: version.activeMinutes,
    isVegetarian: version.isVegetarian,
    isVegan: version.isVegan,
    markedAt: createdAt.toISOString(),
    images: toCatalogImages(version.images, imageBaseUrl),
  }
}
