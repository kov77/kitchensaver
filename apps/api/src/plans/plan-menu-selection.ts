import {
  evaluateMealPool,
  verifyMenuPlan,
  type MealPool,
  type MealType,
  type MenuCandidate,
  type MenuPlanRequest,
} from '@kitchensaver/nutrition'

import type { SelectMenuRequest } from './plan-menus.dto.js'
import { candidateNotAvailable } from './plans.errors.js'

export interface ChosenMeal {
  mealDate: string
  mealType: MealType
  candidate: MenuCandidate
}

export function chooseMenuMeals(
  meals: SelectMenuRequest['meals'],
  {
    participants,
    extraPortions,
    recipes,
    maxMinutes,
  }: Omit<MenuPlanRequest, 'slots'>,
): ChosenMeal[] {
  const pools = new Map<MealType, MealPool>()
  const poolOf = (mealType: MealType) => {
    const known = pools.get(mealType)
    if (known) return known
    const pool = evaluateMealPool({
      mealType,
      participants,
      extraPortions,
      recipes,
      maxMinutes,
    })
    pools.set(mealType, pool)
    return pool
  }

  const chosen = meals.map(({ mealDate, mealType, candidateId }) => {
    const { entries, excluded } = poolOf(mealType)
    const entry = entries.find(({ recipe }) => recipe.id === candidateId)
    if (!entry) {
      const exclusion = excluded.find(
        ({ recipeId }) => recipeId === candidateId,
      )
      throw candidateNotAvailable(exclusion?.reason, { mealDate, mealType })
    }
    return { mealDate, mealType, candidate: entry.candidate }
  })

  const isVerified = verifyMenuPlan(
    {
      emphasis: 'BALANCED',
      warnings: [],
      slots: chosen.map(({ mealDate, mealType, candidate }) => ({
        date: mealDate,
        mealType,
        status: 'FILLED',
        candidate,
        locked: false,
      })),
    },
    {
      slots: meals.map(({ mealDate, mealType }) => ({
        date: mealDate,
        mealType,
      })),
      participants,
      extraPortions,
      recipes,
      maxMinutes,
    },
  )
  if (!isVerified) throw candidateNotAvailable('FINAL_CHECK_FAILED')
  return chosen
}
