import type { Prisma } from '../generated/prisma/client.js'
import type { RECIPE_MARK_VALUES } from './constants.js'
import type { RecipeMarkRow } from './recipe-marks.presenter.js'

export type RecipeMark = (typeof RECIPE_MARK_VALUES)[number]

export type RecipeMarkKind = 'favorite' | 'disliked'

export type RecipeMarkStore = {
  page(
    tx: Prisma.TransactionClient,
    accountId: string,
    cursor: string | undefined,
    take: number,
  ): Promise<RecipeMarkRow[]>
  put(
    tx: Prisma.TransactionClient,
    accountId: string,
    recipeId: string,
  ): Promise<RecipeMarkRow>
  remove(
    tx: Prisma.TransactionClient,
    accountId: string,
    recipeId: string,
  ): Promise<void>
  recipeIds(
    tx: Prisma.TransactionClient,
    accountId: string,
  ): Promise<{ recipeId: string }[]>
}
