import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { RecipeMarksService } from '../recipe-marks/recipe-marks.service.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { reviewMeal } from './plan-meal-detail.js'
import { checkMeal, loadCheckableParticipants } from './plan-meal-review.js'
import { toPlanMealDetail } from './plan-meal-presenter.js'
import { planMealNotFound, planNotFound } from './plans.errors.js'

@Injectable()
export class PlanMealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    private readonly catalog: CatalogService,
    private readonly recipeMarks: RecipeMarksService,
  ) {}

  async get(accountId: string, planId: string, mealId: string) {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: planId, accountId },
      include: {
        participants: {
          orderBy: PARTICIPANT_ORDER,
          include: { person: { select: { name: true } } },
        },
      },
    })
    if (!plan) throw planNotFound()
    const meal = await this.prisma.planMeal.findFirst({
      where: { id: mealId, planId, accountId },
      include: { portions: { orderBy: { personId: 'asc' } } },
    })
    if (!meal) throw planMealNotFound()
    const recipe = await this.catalog.findMealRecipe(meal.recipeVersionId)
    if (!recipe) throw new Error('A plan meal points to an unknown recipe')

    const recipeMark = await this.recipeMarks.markOf(accountId, recipe.recipeId)
    const isArchived = plan.status === 'ARCHIVED'
    const checkable = await loadCheckableParticipants(
      this.people,
      this.prisma,
      accountId,
      plan,
    )
    const checks = checkMeal(recipe, checkable)
    const review = reviewMeal({
      planStatus: plan.status,
      recipe,
      participantIds: plan.participants.map(({ personId }) => personId),
      checks,
      extraPortions: plan.extraPortions,
    })
    return toPlanMealDetail({
      plan: {
        id: plan.id,
        status: plan.status,
        currentRevision: plan.currentRevision,
        extraPortions: plan.extraPortions,
      },
      meal,
      recipe,
      recipeMark,
      names: new Map(
        plan.participants.map(({ personId, person }) => [
          personId,
          person.name,
        ]),
      ),
      checks,
      review,
      checkedAt: isArchived ? null : new Date(),
    })
  }
}
