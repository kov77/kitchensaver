import type {
  MenuPlanResult,
  MenuPlanVariant,
  MenuSlot,
  MenuSlotResult,
} from '@kitchensaver/nutrition'

import {
  type PlanningRecipe,
  toRecipeSummary,
} from '../catalog/planning-recipes.js'
import {
  countExclusions,
  toCandidatePortions,
} from './plan-candidate-presenter.js'
import type {
  MenuSlotDto,
  MenuSlotRefDto,
  MenuVariantDto,
  PlanMenusDto,
  PlanReplacementsDto,
} from './plan-menus.dto.js'

function toSlotRef({ date, mealType }: MenuSlot): MenuSlotRefDto {
  return { mealDate: date, mealType }
}

function toMenuSlot(
  result: MenuSlotResult,
  names: ReadonlyMap<string, string>,
): MenuSlotDto {
  if (result.status === 'UNFILLED') {
    return { ...toSlotRef(result), status: 'UNFILLED', reason: result.reason }
  }
  const { candidate, locked } = result
  return {
    ...toSlotRef(result),
    status: 'FILLED',
    locked,
    candidateId: candidate.recipeId,
    servingsNeeded: candidate.servingsNeeded,
    portions: toCandidatePortions(candidate.portions, names),
    warnings: candidate.warnings,
  }
}

function toMenuVariant(
  { emphasis, slots, warnings }: MenuPlanVariant,
  names: ReadonlyMap<string, string>,
): MenuVariantDto {
  return {
    emphasis,
    slots: slots.map((result) => toMenuSlot(result, names)),
    warnings: warnings.map(({ code, recipeId, slots: repeated }) => ({
      code,
      recipeId,
      slots: repeated.map(toSlotRef),
    })),
  }
}

function findUsedRecipeIds({ variants }: MenuPlanResult) {
  return new Set(
    variants.flatMap(({ slots }) =>
      slots.flatMap((result) =>
        result.status === 'FILLED' ? [result.candidate.recipeId] : [],
      ),
    ),
  )
}

function toRecipeSummaries(
  recipeIds: Iterable<string>,
  recipes: ReadonlyMap<string, PlanningRecipe>,
) {
  return [...recipeIds].map((recipeId) => {
    const recipe = recipes.get(recipeId)
    if (!recipe) throw new Error('A menu points to an unknown recipe')
    return toRecipeSummary(recipe)
  })
}

export function toPlanReplacements(
  revision: number,
  slots: readonly MenuSlotResult[],
  recipes: ReadonlyMap<string, PlanningRecipe>,
  names: ReadonlyMap<string, string>,
): PlanReplacementsDto {
  const recipeIds = new Set(
    slots.flatMap((result) =>
      result.status === 'FILLED' ? [result.candidate.recipeId] : [],
    ),
  )
  return {
    revision,
    slots: slots.map((result) => toMenuSlot(result, names)),
    recipes: toRecipeSummaries(recipeIds, recipes),
  }
}

export function toPlanMenus(
  revision: number,
  result: MenuPlanResult,
  recipes: ReadonlyMap<string, PlanningRecipe>,
  names: ReadonlyMap<string, string>,
): PlanMenusDto {
  return {
    revision,
    variants: result.variants.map((variant) => toMenuVariant(variant, names)),
    recipes: toRecipeSummaries(findUsedRecipeIds(result), recipes),
    pools: result.pools.map(({ excluded, ...pool }) => ({
      ...pool,
      excluded: countExclusions(excluded),
    })),
  }
}
