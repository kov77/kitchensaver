import type {
  CandidateExclusion,
  CandidatePortion,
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
  CandidatePortionDto,
  PlanCandidatesDto,
} from './plan-candidates.dto.js'
import { roundPortionTotals } from './plan-meal-detail.js'

export function toCandidatePortions(
  portions: readonly CandidatePortion[],
  names: ReadonlyMap<string, string>,
): CandidatePortionDto[] {
  return portions.map(({ personId, factor, bound, check, ...totals }) => ({
    personId,
    name: names.get(personId) ?? '',
    factor,
    ...roundPortionTotals(totals),
    bound,
    verdict: check.verdict,
    badge: check.badge,
  }))
}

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
    portions: toCandidatePortions(candidate.portions, names),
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
