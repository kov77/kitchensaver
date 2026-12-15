import {
  findMealCandidates,
  verifyMenuCandidate,
  type CandidateRequest,
  type MealType,
} from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import {
  confirmPlanningRecipe,
  confirmPlanningRecipes,
} from '../catalog/confirmed-recipes.js'
import type { PlanningRecipe } from '../catalog/planning-recipes.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { ProductConfirmationsService } from '../product-confirmations/product-confirmations.service.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { toPlanCandidates } from './plan-candidate-presenter.js'
import type {
  ListCandidatesQuery,
  SelectCandidateRequest,
} from './plan-candidates.dto.js'
import { lockPlan, raiseRevision } from './plan-locks.js'
import { writePlanMeal } from './plan-meal-write.js'
import {
  findDislikedVersionIds,
  loadPlanParticipants,
  type PlanWithParticipants,
} from './plan-request-input.js'
import { assertSlotInPlan } from './plan-slot.js'
import { PlansService } from './plans.service.js'
import {
  candidateNotAvailable,
  planArchived,
  planNotFound,
  planRevisionConflict,
} from './plans.errors.js'

@Injectable()
export class PlanCandidatesService {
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
    { mealDate, mealType }: ListCandidatesQuery,
  ) {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id: planId, accountId },
      include: { participants: { orderBy: PARTICIPANT_ORDER } },
    })
    if (!plan) throw planNotFound()
    if (plan.status === 'ARCHIVED') throw planArchived()
    assertSlotInPlan(plan, mealDate, mealType)
    const planningRecipes = confirmPlanningRecipes(
      await this.catalog.findPlanningRecipes(mealType),
      await this.productConfirmations.findAll(this.prisma, accountId),
      new Date(),
    )
    const { request, names } = await this.buildRequest(
      this.prisma,
      accountId,
      plan,
      mealType,
      planningRecipes,
      await findDislikedVersionIds(this.prisma, accountId, planningRecipes),
    )
    return toPlanCandidates(
      { mealDate, mealType },
      findMealCandidates(request),
      new Map(planningRecipes.map((entry) => [entry.recipe.id, entry])),
      names,
    )
  }

  async select(
    accountId: string,
    planId: string,
    { revision, mealDate, mealType, candidateId }: SelectCandidateRequest,
  ) {
    const foundRecipe = await this.catalog.findPlanningRecipe(
      candidateId,
      mealType,
    )
    const stored = await this.people.withAccountLock(accountId, async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      if (plan.currentRevision !== revision) {
        throw planRevisionConflict(plan.currentRevision)
      }
      assertSlotInPlan(plan, mealDate, mealType)
      if (!foundRecipe) throw candidateNotAvailable()
      const planningRecipe = confirmPlanningRecipe(
        foundRecipe,
        await this.productConfirmations.findAll(tx, accountId),
        new Date(),
      )

      const { request } = await this.buildRequest(
        tx,
        accountId,
        plan,
        mealType,
        [planningRecipe],
        [],
      )
      const [candidate] = findMealCandidates({
        ...request,
        limit: 1,
      }).candidates
      if (
        !candidate ||
        !verifyMenuCandidate(candidate, planningRecipe.recipe, request)
      ) {
        const { excluded } = findMealCandidates(request)
        throw candidateNotAvailable(excluded[0]?.reason)
      }

      await writePlanMeal(
        tx,
        { planId, accountId, mealDate, mealType },
        candidate,
      )
      await raiseRevision(tx, accountId, planId, revision)
      return this.plans.findDetail(tx, accountId, planId)
    })
    return this.plans.present(stored)
  }

  private async buildRequest(
    reader: Prisma.TransactionClient,
    accountId: string,
    plan: PlanWithParticipants,
    mealType: MealType,
    planningRecipes: readonly PlanningRecipe[],
    dislikedRecipeIds: readonly string[],
  ) {
    const { participants, names, maxMinutes } = await loadPlanParticipants(
      this.people,
      reader,
      accountId,
      plan,
    )
    const request: CandidateRequest = {
      mealType,
      participants,
      extraPortions: plan.extraPortions,
      recipes: planningRecipes.map(({ recipe }) => recipe),
      dislikedRecipeIds,
      maxMinutes,
    }
    return { request, names }
  }
}
