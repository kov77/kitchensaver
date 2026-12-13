import {
  checkSharedMeal,
  type CandidateParticipant,
  type SharedMealParticipantResult,
} from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import type { PlanStatus, Prisma } from '../generated/prisma/client.js'
import type { PeopleService } from '../people/people.service.js'
import {
  type StoredParticipant,
  toCandidateParticipant,
} from './plan-candidate-input.js'

interface ReviewedPlan {
  status: PlanStatus
  participants: StoredParticipant[]
}

export async function loadCheckableParticipants(
  people: PeopleService,
  reader: Prisma.TransactionClient,
  accountId: string,
  { status, participants }: ReviewedPlan,
): Promise<CandidateParticipant[]> {
  if (status === 'ARCHIVED') return []
  const live = await people.loadForPlanning(
    reader,
    accountId,
    participants.map(({ personId }) => personId),
  )
  const liveById = new Map(live.map((person) => [person.id, person]))
  return participants.flatMap((participant) => {
    const profile = liveById.get(participant.personId)
    return profile ? [toCandidateParticipant(participant, profile)] : []
  })
}

export function checkMeal(
  { checked }: MealRecipe,
  checkable: readonly CandidateParticipant[],
): Map<string, SharedMealParticipantResult> {
  if (checkable.length === 0) return new Map()
  const results = checkSharedMeal(
    checked.ingredients,
    checkable.map(({ personId, restrictions }) => ({
      personId,
      restrictions,
      addOns: [],
    })),
  )
  return new Map(results.map((entry) => [entry.personId, entry]))
}
