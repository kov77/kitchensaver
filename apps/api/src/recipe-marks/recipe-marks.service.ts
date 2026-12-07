import { Injectable } from '@nestjs/common'

import { encodeCursor } from '../common/pagination.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { MARKABLE_RECIPE_WHERE } from './constants.js'
import { RECIPE_MARK_STORES } from './recipe-mark-stores.js'
import type { ListRecipeMarksQuery } from './recipe-marks.dto.js'
import { recipeNotFound } from './recipe-marks.errors.js'
import { toRecipeMark } from './recipe-marks.presenter.js'
import type { RecipeMarkKind } from './types.js'

@Injectable()
export class RecipeMarksService {
  constructor(private readonly prisma: PrismaService) {}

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
      items: page.flatMap((row) => toRecipeMark(row) ?? []),
      nextCursor:
        rows.length > limit && lastRow ? encodeCursor(lastRow.id) : null,
    }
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
    const mark = toRecipeMark(row)
    if (!mark) throw recipeNotFound()
    return mark
  }

  async remove(kind: RecipeMarkKind, accountId: string, recipeId: string) {
    await RECIPE_MARK_STORES[kind].own.remove(this.prisma, accountId, recipeId)
  }
}
