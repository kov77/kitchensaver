import { RECIPE_MARK_SELECT } from './constants.js'
import type { RecipeMarkKind, RecipeMarkStore } from './types.js'
import { pageWhere } from './utils.js'

const favoriteStore: RecipeMarkStore = {
  page: (tx, accountId, cursor, take) =>
    tx.favoriteRecipe.findMany({
      where: pageWhere(accountId, cursor),
      select: RECIPE_MARK_SELECT,
      orderBy: { id: 'desc' },
      take,
    }),
  put: (tx, accountId, recipeId) =>
    tx.favoriteRecipe.upsert({
      where: { accountId_recipeId: { accountId, recipeId } },
      create: { accountId, recipeId },
      update: {},
      select: RECIPE_MARK_SELECT,
    }),
  remove: async (tx, accountId, recipeId) => {
    await tx.favoriteRecipe.deleteMany({ where: { accountId, recipeId } })
  },
  recipeIds: (tx, accountId) =>
    tx.favoriteRecipe.findMany({
      where: { accountId },
      select: { recipeId: true },
      orderBy: { id: 'asc' },
    }),
}

const dislikedStore: RecipeMarkStore = {
  page: (tx, accountId, cursor, take) =>
    tx.dislikedRecipe.findMany({
      where: pageWhere(accountId, cursor),
      select: RECIPE_MARK_SELECT,
      orderBy: { id: 'desc' },
      take,
    }),
  put: (tx, accountId, recipeId) =>
    tx.dislikedRecipe.upsert({
      where: { accountId_recipeId: { accountId, recipeId } },
      create: { accountId, recipeId },
      update: {},
      select: RECIPE_MARK_SELECT,
    }),
  remove: async (tx, accountId, recipeId) => {
    await tx.dislikedRecipe.deleteMany({ where: { accountId, recipeId } })
  },
  recipeIds: (tx, accountId) =>
    tx.dislikedRecipe.findMany({
      where: { accountId },
      select: { recipeId: true },
      orderBy: { id: 'asc' },
    }),
}

export const RECIPE_MARK_STORES = {
  favorite: { own: favoriteStore, opposite: dislikedStore },
  disliked: { own: dislikedStore, opposite: favoriteStore },
} as const satisfies Record<
  RecipeMarkKind,
  { own: RecipeMarkStore; opposite: RecipeMarkStore }
>
