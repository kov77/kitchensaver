import {
  buildShoppingList,
  sumServings,
  type ShoppingMeal,
} from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import type { PlanShoppingListDto } from './plan-shopping.dto.js'
import { planNotFound } from './plans.errors.js'

@Injectable()
export class PlanShoppingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  async get(accountId: string, planId: string): Promise<PlanShoppingListDto> {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: planId, accountId },
      select: {
        currentRevision: true,
        extraPortions: true,
        meals: {
          select: {
            id: true,
            recipeVersionId: true,
            portions: { select: { factor: true } },
          },
          orderBy: { id: 'asc' },
        },
      },
    })
    if (!plan) throw planNotFound()
    const recipes = await this.catalog.findShoppingRecipes(
      plan.meals.map(({ recipeVersionId }) => recipeVersionId),
    )
    const meals = plan.meals.flatMap(
      ({ id, recipeVersionId, portions }): ShoppingMeal[] => {
        const servingsNeeded = sumServings(
          portions.map(({ factor }) => factor.toNumber()),
          plan.extraPortions,
        )
        if (servingsNeeded === 0) return []
        const recipe = recipes.get(recipeVersionId)
        if (!recipe) throw new Error('A plan meal points to an unknown recipe')
        return [
          {
            mealId: id,
            servingsNeeded,
            recipeServings: recipe.servings,
            ingredients: recipe.ingredients,
          },
        ]
      },
    )
    return {
      revision: plan.currentRevision,
      items: buildShoppingList(meals),
    }
  }
}
