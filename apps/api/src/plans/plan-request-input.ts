import type { PlanningRecipe } from '../catalog/planning-recipes.js'
import type { MealPlan, Prisma } from '../generated/prisma/client.js'
import type { PeopleService } from '../people/people.service.js'
import {
  type StoredParticipant,
  toCandidateParticipant,
} from './plan-candidate-input.js'
import { storedPlanConfigSchema } from './plan-config.js'

export type PlanWithParticipants = MealPlan & {
  participants: StoredParticipant[]
}

export async function loadPlanParticipants(
  people: PeopleService,
  reader: Prisma.TransactionClient,
  accountId: string,
  plan: PlanWithParticipants,
) {
  const live = await people.loadForPlanning(
    reader,
    accountId,
    plan.participants.map(({ personId }) => personId),
  )
  const liveById = new Map(live.map((person) => [person.id, person]))
  const { modes } = storedPlanConfigSchema.parse(plan.config)
  return {
    participants: plan.participants.map((participant) =>
      toCandidateParticipant(participant, liveById.get(participant.personId)),
    ),
    names: new Map(live.map(({ id, name }) => [id, name])),
    maxMinutes: modes.maxCookingMinutes,
  }
}

export async function findDislikedVersionIds(
  { dislikedRecipe }: Prisma.TransactionClient,
  accountId: string,
  planningRecipes: readonly PlanningRecipe[],
) {
  const disliked = await dislikedRecipe.findMany({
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
