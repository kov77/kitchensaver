import type { Prisma } from '../generated/prisma/client.js'
import type { RecipeMarkRow } from './recipe-marks.presenter.js'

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
}
