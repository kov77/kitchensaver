import {
  findMealCandidates,
  verifyMenuCandidate,
  type CandidateRequest,
  type MealType,
} from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import type { PlanningRecipe } from '../catalog/planning-recipes.js'
import type { MealPlan, Prisma } from '../generated/prisma/client.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { storedPlanConfigSchema } from './plan-config.js'
import {
  type StoredParticipant,
  toCandidateParticipant,
} from './plan-candidate-input.js'
import { toPlanCandidates } from './plan-candidate-presenter.js'
import type {
  ListCandidatesQuery,
  SelectCandidateRequest,
} from './plan-candidates.dto.js'
import { lockPlan, raiseRevision } from './plan-locks.js'
import { assertSlotInPlan } from './plan-slot.js'
import { PlansService } from './plans.service.js'
import {
  candidateNotAvailable,
  planArchived,
  planNotFound,
  planRevisionConflict,
} from './plans.errors.js'
import { toDbDate } from '../common/dates.js'

type PlanWithParticipants = MealPlan & { participants: StoredParticipant[] }

@Injectable()
export class PlanCandidatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    private readonly catalog: CatalogService,
    private readonly plans: PlansService,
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
    const planningRecipes = await this.catalog.findPlanningRecipes(mealType)
    const { request, names } = await this.buildRequest(
      this.prisma,
      accountId,
      plan,
      mealType,
      planningRecipes,
      await this.findDislikedVersionIds(accountId, planningRecipes),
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
    const planningRecipe = await this.catalog.findPlanningRecipe(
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
      if (!planningRecipe) throw candidateNotAvailable()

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

      await tx.planMeal.deleteMany({
        where: { planId, accountId, mealDate: toDbDate(mealDate), mealType },
      })
      const { id: planMealId } = await tx.planMeal.create({
        data: {
          planId,
          accountId,
          mealDate: toDbDate(mealDate),
          mealType,
          recipeVersionId: candidate.recipeId,
        },
        select: { id: true },
      })
      await tx.mealParticipantPortion.createMany({
        data: candidate.portions.map(
          ({ personId, factor, kcal, targetKcal, deviationRatio, bound }) => ({
            planMealId,
            planId,
            personId,
            factor,
            nutritionTotals: { kcal, targetKcal, deviationRatio, bound },
          }),
        ),
      })
      await raiseRevision(tx, accountId, planId, revision)
      return this.plans.findDetail(tx, accountId, planId)
    })
    return this.plans.present(stored)
  }

  private async findDislikedVersionIds(
    accountId: string,
    planningRecipes: readonly PlanningRecipe[],
  ) {
    const disliked = await this.prisma.dislikedRecipe.findMany({
      where: {
        accountId,
        recipeId: { in: planningRecipes.map(({ recipeId }) => recipeId) },
      },
      select: { recipeId: true },
    })
    const dislikedRecipeIds = new Set(disliked.map(({ recipeId }) => recipeId))
    return planningRecipes
      .filter(({ recipeId }) => dislikedRecipeIds.has(recipeId))
      .map(({ recipe }) => recipe.id)
  }

  private async buildRequest(
    reader: Prisma.TransactionClient,
    accountId: string,
    plan: PlanWithParticipants,
    mealType: MealType,
    planningRecipes: readonly PlanningRecipe[],
    dislikedRecipeIds: readonly string[],
  ) {
    const live = await this.people.loadForPlanning(
      reader,
      accountId,
      plan.participants.map(({ personId }) => personId),
    )
    const liveById = new Map(live.map((person) => [person.id, person]))
    const { modes } = storedPlanConfigSchema.parse(plan.config)
    const request: CandidateRequest = {
      mealType,
      participants: plan.participants.map((participant) =>
        toCandidateParticipant(participant, liveById.get(participant.personId)),
      ),
      extraPortions: plan.extraPortions,
      recipes: planningRecipes.map(({ recipe }) => recipe),
      dislikedRecipeIds,
      maxMinutes: modes.maxCookingMinutes,
    }
    return {
      request,
      names: new Map(live.map(({ id, name }) => [id, name])),
    }
  }
}
