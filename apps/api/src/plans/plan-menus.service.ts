import { planMenus, type MenuSlot } from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import { confirmPlanningRecipes } from '../catalog/confirmed-recipes.js'
import { toIsoDate } from '../common/dates.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { ProductConfirmationsService } from '../product-confirmations/product-confirmations.service.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { storedPlanConfigSchema } from './plan-config.js'
import { lockPlan, raiseRevision } from './plan-locks.js'
import { toPlanMenus, toPlanReplacements } from './plan-menu-presenter.js'
import { chooseMenuMeals } from './plan-menu-selection.js'
import type {
  ListMenusQuery,
  PreviewReplacementsRequest,
  SelectMenuRequest,
} from './plan-menus.dto.js'
import { writePlanMeal } from './plan-meal-write.js'
import {
  findDislikedVersionIds,
  loadPlanParticipants,
} from './plan-request-input.js'
import { assertSlotInPlan, listPlanSlots } from './plan-slot.js'
import { PlansService } from './plans.service.js'
import {
  planArchived,
  planNotFound,
  planRevisionConflict,
} from './plans.errors.js'

function toSlotKey({ date, mealType }: MenuSlot) {
  return `${date}|${mealType}`
}

@Injectable()
export class PlanMenusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    private readonly catalog: CatalogService,
    private readonly plans: PlansService,
    private readonly productConfirmations: ProductConfirmationsService,
  ) {}

  async list(
    accountId: string,
    planId: string,
    { variants, keepMeals }: ListMenusQuery,
  ) {
    const { plan, request, recipesById, names } = await this.loadPlanning(
      accountId,
      planId,
    )
    const result = planMenus({
      ...request,
      slots: listPlanSlots(plan),
      lockedMeals: keepMeals
        ? await this.findLockedMeals(accountId, planId)
        : [],
      variants,
    })
    return toPlanMenus(plan.currentRevision, result, recipesById, names)
  }

  async previewReplacements(
    accountId: string,
    planId: string,
    { revision, targetSlots }: PreviewReplacementsRequest,
  ) {
    const { plan, request, recipesById, names } = await this.loadPlanning(
      accountId,
      planId,
    )
    if (plan.currentRevision !== revision) {
      throw planRevisionConflict(plan.currentRevision)
    }
    for (const { mealDate, mealType } of targetSlots) {
      assertSlotInPlan(plan, mealDate, mealType)
    }
    const targets = targetSlots.map(
      ({ mealDate, mealType, excludedCandidateIds }) => ({
        date: mealDate,
        mealType,
        excludedCandidateIds,
      }),
    )
    const targetKeys = new Set(targets.map(toSlotKey))
    const storedMeals = await this.findLockedMeals(accountId, planId)
    const keptMeals = storedMeals.filter(
      (meal) => !targetKeys.has(toSlotKey(meal)),
    )
    const [variant] = planMenus({
      ...request,
      slots: [...targets, ...keptMeals].map(({ date, mealType }) => ({
        date,
        mealType,
      })),
      lockedMeals: keptMeals,
      excludedMeals: [
        ...targets.flatMap(({ date, mealType, excludedCandidateIds }) =>
          excludedCandidateIds.map((recipeId) => ({
            date,
            mealType,
            recipeId,
          })),
        ),
        ...storedMeals.filter((meal) => targetKeys.has(toSlotKey(meal))),
      ],
      variants: 1,
    }).variants
    return toPlanReplacements(
      plan.currentRevision,
      (variant?.slots ?? []).filter((result) =>
        targetKeys.has(toSlotKey(result)),
      ),
      recipesById,
      names,
    )
  }

  async select(
    accountId: string,
    planId: string,
    { revision, meals }: SelectMenuRequest,
  ) {
    const foundRecipes = await this.catalog.findPlanningRecipesByIds(
      meals.map(({ candidateId }) => candidateId),
    )
    const stored = await this.people.withAccountLock(accountId, async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      if (plan.currentRevision !== revision) {
        throw planRevisionConflict(plan.currentRevision)
      }
      for (const { mealDate, mealType } of meals) {
        assertSlotInPlan(plan, mealDate, mealType)
      }

      const planningRecipes = confirmPlanningRecipes(
        foundRecipes,
        await this.productConfirmations.findAll(tx, accountId),
        new Date(),
      )
      const { participants, maxMinutes } = await loadPlanParticipants(
        this.people,
        tx,
        accountId,
        plan,
      )
      const chosen = chooseMenuMeals(meals, {
        participants,
        extraPortions: plan.extraPortions,
        recipes: planningRecipes.map(({ recipe }) => recipe),
        maxMinutes,
      })

      for (const { mealDate, mealType, candidate } of chosen) {
        await writePlanMeal(
          tx,
          { planId, accountId, mealDate, mealType },
          candidate,
        )
      }
      await raiseRevision(tx, accountId, planId, revision)
      return this.plans.findDetail(tx, accountId, planId)
    })
    return this.plans.present(stored)
  }

  private async loadPlanning(accountId: string, planId: string) {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: planId, accountId },
      include: { participants: { orderBy: PARTICIPANT_ORDER } },
    })
    if (!plan) throw planNotFound()
    if (plan.status === 'ARCHIVED') throw planArchived()
    const { mealTypes } = storedPlanConfigSchema.parse(plan.config)
    const planningRecipes = confirmPlanningRecipes(
      (
        await Promise.all(
          mealTypes.map((mealType) =>
            this.catalog.findPlanningRecipes(mealType),
          ),
        )
      ).flat(),
      await this.productConfirmations.findAll(this.prisma, accountId),
      new Date(),
    )
    const { participants, names, maxMinutes } = await loadPlanParticipants(
      this.people,
      this.prisma,
      accountId,
      plan,
    )
    return {
      plan,
      names,
      recipesById: new Map(
        planningRecipes.map((entry) => [entry.recipe.id, entry]),
      ),
      request: {
        participants,
        extraPortions: plan.extraPortions,
        recipes: planningRecipes.map(({ recipe }) => recipe),
        dislikedRecipeIds: await findDislikedVersionIds(
          this.prisma,
          accountId,
          planningRecipes,
        ),
        maxMinutes,
      },
    }
  }

  private async findLockedMeals(accountId: string, planId: string) {
    const meals = await this.prisma.planMeal.findMany({
      where: { planId, accountId },
      select: { mealDate: true, mealType: true, recipeVersionId: true },
    })
    return meals.map(({ mealDate, mealType, recipeVersionId }) => ({
      date: toIsoDate(mealDate),
      mealType,
      recipeId: recipeVersionId,
    }))
  }
}
