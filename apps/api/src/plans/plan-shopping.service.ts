import { buildShoppingList, sumServings } from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import { confirmMealRecipe } from '../catalog/confirmed-recipes.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { ProductConfirmationsService } from '../product-confirmations/product-confirmations.service.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { findLabelCheckFoodKeys, reviewMeal } from './plan-meal-detail.js'
import { checkMeal, loadCheckableParticipants } from './plan-meal-review.js'
import type { PlanShoppingListDto } from './plan-shopping.dto.js'
import {
  foodImageKey,
  newestFoodFacts,
  toShoppingManualItem,
  toShoppingListItems,
  toShoppingListMeal,
} from './plan-shopping-presenter.js'
import { planNotFound } from './plans.errors.js'

@Injectable()
export class PlanShoppingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    private readonly catalog: CatalogService,
    private readonly productConfirmations: ProductConfirmationsService,
  ) {}

  async get(accountId: string, planId: string): Promise<PlanShoppingListDto> {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: planId, accountId },
      include: {
        participants: { orderBy: PARTICIPANT_ORDER },
        meals: {
          include: { portions: { select: { factor: true } } },
          orderBy: [{ mealDate: 'asc' }, { mealType: 'asc' }],
        },
      },
    })
    if (!plan) throw planNotFound()
    const recipes = await this.catalog.findMealRecipes(
      plan.meals.map(({ recipeVersionId }) => recipeVersionId),
    )
    const checkable = await loadCheckableParticipants(
      this.people,
      this.prisma,
      accountId,
      plan,
    )
    const confirmations = await this.productConfirmations.findAll(
      this.prisma,
      accountId,
    )
    const { shoppingMark, shoppingManualItem } = this.prisma
    const marks = await shoppingMark.findMany({ where: { planId, accountId } })
    const manualItems = await shoppingManualItem.findMany({
      where: { planId, accountId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    const now = new Date()
    const participantIds = plan.participants.map(({ personId }) => personId)

    const cookings = plan.meals.flatMap((meal) => {
      const servingsNeeded = sumServings(
        meal.portions.map(({ factor }) => factor.toNumber()),
        plan.extraPortions,
      )
      if (servingsNeeded === 0) return []
      const storedRecipe = recipes.get(meal.recipeVersionId)
      if (!storedRecipe) {
        throw new Error('A plan meal points to an unknown recipe')
      }
      const recipe = confirmMealRecipe(storedRecipe, confirmations, now)
      const checks = checkMeal(recipe, checkable)
      const review = reviewMeal({
        recipe,
        participantIds,
        checks,
        extraPortions: plan.extraPortions,
      })
      const labelFoodKeys = findLabelCheckFoodKeys({
        recipe,
        participantIds,
        checks,
      })
      return [{ meal, recipe, servingsNeeded, review, labelFoodKeys }]
    })

    const meals = cookings.map(({ meal, recipe, review }) =>
      toShoppingListMeal(meal, recipe, review, now),
    )
    const items = buildShoppingList(
      cookings.map(({ meal, recipe, servingsNeeded }) => ({
        mealId: meal.id,
        servingsNeeded,
        recipeServings: recipe.servings,
        ingredients: recipe.ingredients,
      })),
    )
    return {
      revision: plan.currentRevision,
      meals,
      items: toShoppingListItems(
        items,
        meals,
        newestFoodFacts(cookings.flatMap(({ recipe }) => recipe.ingredients)),
        new Map(
          marks.map((mark) => [foodImageKey(mark.foodKey, mark.form), mark]),
        ),
        new Map(
          cookings.map(({ meal, labelFoodKeys }) => [meal.id, labelFoodKeys]),
        ),
      ),
      manualItems: manualItems.map(toShoppingManualItem),
    }
  }
}
