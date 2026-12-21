import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { encodeCursor } from '../common/pagination.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { MARKABLE_RECIPE_WHERE } from './constants.js'
import { RECIPE_MARK_STORES } from './recipe-mark-stores.js'
import type { ListRecipeMarksQuery } from './recipe-marks.dto.js'
import { recipeNotFound } from './recipe-marks.errors.js'
import { toRecipeMark } from './recipe-marks.presenter.js'
import type { RecipeMark, RecipeMarkKind } from './types.js'
import type { Env } from '../config/env.js'

@Injectable()
export class RecipeMarksService {
  private readonly imageBaseUrl: string | undefined

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.imageBaseUrl = config.get('CATALOG_IMAGE_BASE_URL', { infer: true })
  }

  async list(
    kind: RecipeMarkKind,
    accountId: string,
    { limit, cursor }: ListRecipeMarksQuery,
  ) {
    const rows = await RECIPE_MARK_STORES[kind].own.page(
      this.prisma,
      accountId,
      cursor,
      limit + 1,
    )
    const page = rows.slice(0, limit)
    const lastRow = page.at(-1)
    return {
      items: page.flatMap((row) => toRecipeMark(row, this.imageBaseUrl) ?? []),
      nextCursor:
        rows.length > limit && lastRow ? encodeCursor(lastRow.id) : null,
    }
  }

  async favoriteIds(accountId: string) {
    const rows = await this.prisma.favoriteRecipe.findMany({
      where: { accountId },
      select: { recipeId: true },
      orderBy: { id: 'asc' },
    })
    return { recipeIds: rows.map(({ recipeId }) => recipeId) }
  }

  async markOf(
    accountId: string,
    recipeId: string,
  ): Promise<RecipeMark | null> {
    const where = { accountId, recipeId }
    const [favorite, disliked] = await Promise.all([
      this.prisma.favoriteRecipe.findFirst({ where, select: { id: true } }),
      this.prisma.dislikedRecipe.findFirst({ where, select: { id: true } }),
    ])
    if (favorite) return 'FAVORITE'
    return disliked ? 'NOT_FOR_ME' : null
  }

  async add(kind: RecipeMarkKind, accountId: string, recipeId: string) {
    const { own, opposite } = RECIPE_MARK_STORES[kind]
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${accountId}::uuid::text || ':' || ${recipeId}::uuid::text, 0)
        )`
      const recipe = await tx.recipe.findFirst({
        where: { id: recipeId, ...MARKABLE_RECIPE_WHERE },
        select: { id: true },
      })
      if (!recipe) throw recipeNotFound()
      await opposite.remove(tx, accountId, recipeId)
      return own.put(tx, accountId, recipeId)
    })
    const mark = toRecipeMark(row, this.imageBaseUrl)
    if (!mark) throw recipeNotFound()
    return mark
  }

  async remove(kind: RecipeMarkKind, accountId: string, recipeId: string) {
    await RECIPE_MARK_STORES[kind].own.remove(this.prisma, accountId, recipeId)
  }
}
