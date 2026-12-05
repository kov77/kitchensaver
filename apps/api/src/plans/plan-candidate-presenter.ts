import type {
  CandidateExclusion,
  MealType,
  MenuCandidate,
} from '@kitchensaver/nutrition'

import {
  type PlanningRecipe,
  toRecipeSummary,
} from '../catalog/planning-recipes.js'
import type {
  CandidateDto,
  CandidateExclusionCountDto,
  PlanCandidatesDto,
} from './plan-candidates.dto.js'

function toCandidate(
  candidate: MenuCandidate,
  recipes: ReadonlyMap<string, PlanningRecipe>,
  names: ReadonlyMap<string, string>,
): CandidateDto {
  const recipe = recipes.get(candidate.recipeId)
  if (!recipe) throw new Error('A candidate points to an unknown recipe')
  return {
    candidateId: candidate.recipeId,
    recipe: toRecipeSummary(recipe),
    servingsNeeded: candidate.servingsNeeded,
    extraPortions: candidate.extraPortions,
    portions: candidate.portions.map(
      ({
        personId,
        factor,
        kcal,
        targetKcal,
        deviationRatio,
        bound,
        check,
      }) => ({
        personId,
        name: names.get(personId) ?? '',
        factor,
        kcal,
        targetKcal,
        deviationRatio,
        bound,
        verdict: check.verdict,
        badge: check.badge,
      }),
    ),
    warnings: candidate.warnings,
  }
}

export function countExclusions(
  excluded: readonly CandidateExclusion[],
): CandidateExclusionCountDto[] {
  const counts = new Map<string, number>()
  for (const { reason } of excluded) {
    counts.set(reason, (counts.get(reason) ?? 0) + 1)
  }
  return [...counts]
    .map(([reason, count]) => ({ reason, count }))
    .sort((first, second) => (first.reason < second.reason ? -1 : 1))
}

export function toPlanCandidates(
  { mealDate, mealType }: { mealDate: string; mealType: MealType },
  result: {
    candidates: readonly MenuCandidate[]
    excluded: readonly CandidateExclusion[]
    consideredCount: number
  },
  recipes: ReadonlyMap<string, PlanningRecipe>,
  names: ReadonlyMap<string, string>,
): PlanCandidatesDto {
  return {
    mealDate,
    mealType,
    candidates: result.candidates.map((candidate) =>
      toCandidate(candidate, recipes, names),
    ),
    consideredCount: result.consideredCount,
    excluded: countExclusions(result.excluded),
  }
}
