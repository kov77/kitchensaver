import type {
  PlanDetail,
  PlanMeal,
  ShoppingListItem,
  ShoppingListMeal,
} from '@/api/types'
import { toIsoDate } from '@/utils/dates'

import { DEFAULT_MODES } from './constants'
import type { DraftPlan, PlanDraft } from './types'
import {
  buildCreatePlanBody,
  confirmKcalWarning,
  countExcluded,
  createInitialFlowState,
  findItemReviewMeals,
  findMealsToReview,
  findSlotMealId,
  formatPlanPeriod,
  getFirstSlot,
  getMealsOfDay,
  getSelectedPersonIds,
  listPlanDays,
  planFlowReducer,
} from './utils'

const TODAY = new Date(2026, 11, 3)

function draftWith(changes: Partial<PlanDraft> = {}): PlanDraft {
  return { ...createInitialFlowState(TODAY).draft, ...changes }
}

describe('createInitialFlowState', () => {
  it('starts at the people step with one dinner for today', () => {
    const { step, draft } = createInitialFlowState(TODAY)

    expect(step).toBe('people')
    expect(draft.when).toEqual({
      startDate: TODAY,
      days: '1',
      mealTypes: ['DINNER'],
      hasExtraPortions: false,
      extraPortions: 1,
    })
    expect(draft.modes).toEqual(DEFAULT_MODES)
    expect(draft.participants).toEqual({})
  })
})

describe('planFlowReducer', () => {
  const initial = createInitialFlowState(TODAY)

  it('goes forward and keeps what each step submitted', () => {
    const participants = { 'p-1': { isSelected: true, kcal: '' } }
    const afterPeople = planFlowReducer(initial, {
      type: 'peopleSubmitted',
      participants,
    })
    const when = { ...initial.draft.when, days: '3' as const }
    const afterWhen = planFlowReducer(afterPeople, {
      type: 'whenSubmitted',
      when,
    })

    expect(afterPeople.step).toBe('when')
    expect(afterWhen.step).toBe('priorities')
    expect(afterWhen.draft.participants).toEqual(participants)
    expect(afterWhen.draft.when.days).toBe('3')
  })

  it('goes back and keeps the values typed on the way', () => {
    const when = { ...initial.draft.when, mealTypes: ['LUNCH' as const] }
    const modes = { ...DEFAULT_MODES, variety: true }

    const backFromWhen = planFlowReducer(
      { ...initial, step: 'when' },
      { type: 'whenBack', when },
    )
    const backFromPriorities = planFlowReducer(
      { ...initial, step: 'priorities' },
      { type: 'prioritiesBack', modes },
    )

    expect(backFromWhen.step).toBe('people')
    expect(backFromWhen.draft.when.mealTypes).toEqual(['LUNCH'])
    expect(backFromPriorities.step).toBe('when')
    expect(backFromPriorities.draft.modes.variety).toBe(true)
  })

  it('opens the options with the created plan and keeps the draft', () => {
    const plan: DraftPlan = {
      id: 'plan-1',
      revision: 1,
      slot: { mealDate: '2026-12-03', mealType: 'DINNER' },
    }

    const state = planFlowReducer(
      { ...initial, step: 'priorities' },
      { type: 'planCreated', plan },
    )

    expect(state.step).toBe('options')
    expect(state.plan).toEqual(plan)
    expect(state.draft).toBe(initial.draft)
  })

  it('updates only the revision of the plan', () => {
    const plan: DraftPlan = {
      id: 'plan-1',
      revision: 1,
      slot: { mealDate: '2026-12-03', mealType: 'DINNER' },
    }

    const state = planFlowReducer(
      { ...initial, step: 'options', plan },
      { type: 'planRevised', revision: 4 },
    )

    expect(state.plan).toEqual({ ...plan, revision: 4 })
    expect(state.step).toBe('options')
  })

  it('ignores a new revision when there is no plan', () => {
    expect(planFlowReducer(initial, { type: 'planRevised', revision: 2 })).toBe(
      initial,
    )
  })

  it('closes the options back to the last step and forgets the plan', () => {
    const plan: DraftPlan = {
      id: 'plan-1',
      revision: 1,
      slot: { mealDate: '2026-12-03', mealType: 'DINNER' },
    }

    const state = planFlowReducer(
      { ...initial, step: 'options', plan },
      { type: 'optionsClosed' },
    )

    expect(state.step).toBe('priorities')
    expect(state.plan).toBeNull()
  })

  it('steps back from the options to the priorities', () => {
    expect(
      planFlowReducer({ ...initial, step: 'options' }, { type: 'back' }).step,
    ).toBe('priorities')
  })
})

describe('getFirstSlot', () => {
  it.each([
    [['DINNER', 'LUNCH'], 'DINNER'],
    [['SNACK', 'LUNCH'], 'LUNCH'],
    [['SNACK', 'BREAKFAST'], 'BREAKFAST'],
    [['SNACK'], 'SNACK'],
  ] as const)('picks the meal for %j', (mealTypes, expected) => {
    expect(
      getFirstSlot({ periodStart: '2026-12-07', mealTypes: [...mealTypes] }),
    ).toEqual({ mealDate: '2026-12-07', mealType: expected })
  })

  it('refuses a plan without a meal type', () => {
    expect(() =>
      getFirstSlot({ periodStart: '2026-12-07', mealTypes: [] }),
    ).toThrow()
  })
})

describe('countExcluded', () => {
  const candidates = {
    mealDate: '2026-12-07',
    mealType: 'DINNER' as const,
    candidates: [],
    consideredCount: 5,
    excluded: [{ reason: 'TOO_SLOW' as const, count: 3 }],
  }

  it('counts one reason and gives zero for a missing one', () => {
    expect(countExcluded(candidates, 'TOO_SLOW')).toBe(3)
    expect(countExcluded(candidates, 'BLOCKED_BY_RESTRICTION')).toBe(0)
  })
})

describe('getSelectedPersonIds', () => {
  it('lists only the selected people', () => {
    expect(
      getSelectedPersonIds({
        a: { isSelected: true, kcal: '' },
        b: { isSelected: false, kcal: '1800' },
        c: { isSelected: true, kcal: '' },
      }),
    ).toEqual(['a', 'c'])
  })
})

describe('buildCreatePlanBody', () => {
  it('builds a request for one dinner for the selected people', () => {
    const body = buildCreatePlanBody(
      draftWith({
        participants: {
          a: { isSelected: true, kcal: '' },
          b: { isSelected: false, kcal: '' },
        },
      }),
    )

    expect(body).toEqual({
      participantIds: ['a'],
      kcalOverrides: [],
      periodStart: toIsoDate(TODAY),
      days: 1,
      timezone: expect.any(String),
      mealTypes: ['DINNER'],
      modes: DEFAULT_MODES,
      extraPortions: 0,
    })
  })

  it('sends an override only for a selected person with a value', () => {
    const body = buildCreatePlanBody(
      draftWith({
        participants: {
          a: { isSelected: true, kcal: ' 1800 ' },
          b: { isSelected: true, kcal: '' },
          c: { isSelected: false, kcal: '1500' },
        },
      }),
    )

    expect(body.kcalOverrides).toEqual([{ personId: 'a', dailyKcal: 1800 }])
  })

  it('sends extra portions only when the toggle is on', () => {
    const when = {
      ...createInitialFlowState(TODAY).draft.when,
      extraPortions: 4,
    }

    expect(
      buildCreatePlanBody(
        draftWith({ when: { ...when, hasExtraPortions: false } }),
      ).extraPortions,
    ).toBe(0)
    expect(
      buildCreatePlanBody(
        draftWith({ when: { ...when, hasExtraPortions: true } }),
      ).extraPortions,
    ).toBe(4)
  })

  it('turns macro fit off when nobody is selected', () => {
    const modes = { ...DEFAULT_MODES, macroFit: true }

    expect(buildCreatePlanBody(draftWith({ modes })).modes?.macroFit).toBe(
      false,
    )
    expect(
      buildCreatePlanBody(
        draftWith({
          modes,
          participants: { a: { isSelected: true, kcal: '' } },
        }),
      ).modes?.macroFit,
    ).toBe(true)
  })

  it('sends the zone of the device', () => {
    expect(buildCreatePlanBody(draftWith()).timezone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    )
  })
})

describe('confirmKcalWarning', () => {
  it('confirms the exact value of the warned person only', () => {
    const body = confirmKcalWarning(
      {
        participantIds: ['a', 'b'],
        kcalOverrides: [
          { personId: 'a', dailyKcal: 3500 },
          { personId: 'b', dailyKcal: 3600 },
        ],
        periodStart: '2026-12-03',
        days: 1,
        timezone: 'UTC',
        mealTypes: ['DINNER'],
      },
      'a',
    )

    expect(body.kcalOverrides).toEqual([
      { personId: 'a', dailyKcal: 3500, warningConfirmedFor: 3500 },
      { personId: 'b', dailyKcal: 3600 },
    ])
  })
})

function mealOf(
  id: string,
  mealDate: string,
  mealType: PlanDetail['meals'][number]['mealType'],
): PlanDetail['meals'][number] {
  return {
    id,
    mealDate,
    mealType,
    status: 'PLANNED',
    recipe: {
      recipeVersionId: 'version-1',
      slug: 'dish',
      version: 1,
      title: 'Dish',
      cuisine: 'Any',
      totalMinutes: 20,
    },
    servingsNeeded: 1,
    portions: [],
  }
}

describe('findSlotMealId', () => {
  const meals = [
    mealOf('meal-1', '2026-12-07', 'DINNER'),
    mealOf('meal-2', '2026-12-08', 'DINNER'),
  ]

  it('finds the meal of the slot', () => {
    expect(
      findSlotMealId({ meals }, { mealDate: '2026-12-08', mealType: 'DINNER' }),
    ).toBe('meal-2')
  })

  it('has no meal for another slot', () => {
    expect(
      findSlotMealId({ meals }, { mealDate: '2026-12-07', mealType: 'LUNCH' }),
    ).toBeNull()
  })
})

describe('listPlanDays', () => {
  it('lists every day of the plan, across a month end', () => {
    expect(listPlanDays('2026-12-30', 4)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
  })

  it('lists one day for a one day plan', () => {
    expect(listPlanDays('2026-12-07', 1)).toEqual(['2026-12-07'])
  })
})

describe('formatPlanPeriod', () => {
  it('writes one date for one day', () => {
    expect(formatPlanPeriod('2026-12-07', 1)).toBe('7 December 2026')
  })

  it('writes the first and the last day for several days', () => {
    expect(formatPlanPeriod('2026-12-30', 3)).toBe(
      '30 December 2026 – 1 January 2027',
    )
  })
})

describe('getMealsOfDay', () => {
  function mealOf(mealDate: string, mealType: PlanMeal['mealType']): PlanMeal {
    return {
      id: `${mealDate}-${mealType}`,
      mealDate,
      mealType,
      status: 'PLANNED',
      recipe: {
        recipeVersionId: 'version-1',
        slug: 'rice',
        version: 1,
        title: 'Rice',
        cuisine: 'Any',
        totalMinutes: 20,
      },
      servingsNeeded: 2,
      portions: [],
    }
  }

  it('keeps only the day and orders it from breakfast to snack', () => {
    const meals = [
      mealOf('2026-12-07', 'SNACK'),
      mealOf('2026-12-08', 'DINNER'),
      mealOf('2026-12-07', 'DINNER'),
      mealOf('2026-12-07', 'BREAKFAST'),
    ]

    expect(getMealsOfDay(meals, '2026-12-07').map(({ id }) => id)).toEqual([
      '2026-12-07-BREAKFAST',
      '2026-12-07-DINNER',
      '2026-12-07-SNACK',
    ])
  })

  it('returns nothing for a day without meals and leaves the input alone', () => {
    const meals = [mealOf('2026-12-07', 'DINNER')]

    expect(getMealsOfDay(meals, '2026-12-09')).toEqual([])
    expect(meals).toHaveLength(1)
  })
})

describe('shopping list review helpers', () => {
  function shoppingMeal(mealId: string, required: boolean): ShoppingListMeal {
    return {
      mealId,
      mealDate: '2026-12-07',
      mealType: 'DINNER',
      instructionsWithheld: false,
      review: { required, reasons: [], warnings: [], checkedAt: null },
    }
  }

  const MEALS = [
    shoppingMeal('meal-1', false),
    shoppingMeal('meal-2', true),
    shoppingMeal('meal-3', true),
  ]

  function itemWith(reviewMealIds: string[]): ShoppingListItem {
    return {
      foodKey: 'rice',
      form: 'RAW',
      name: 'Rice',
      requiredG: 200,
      optionalG: 0,
      unmeasured: false,
      mealIds: ['meal-1', 'meal-2', 'meal-3'],
      reviewMealIds,
    }
  }

  it('finds the meals whose review is required', () => {
    expect(findMealsToReview(MEALS).map(({ mealId }) => mealId)).toEqual([
      'meal-2',
      'meal-3',
    ])
  })

  it('finds nothing to review when every meal is clear', () => {
    expect(findMealsToReview([shoppingMeal('meal-1', false)])).toEqual([])
  })

  it('finds the meals an item points to, in plan order', () => {
    expect(
      findItemReviewMeals(itemWith(['meal-3', 'meal-2']), MEALS).map(
        ({ mealId }) => mealId,
      ),
    ).toEqual(['meal-2', 'meal-3'])
  })

  it('finds nothing for an item that points to no meal or to an unknown meal', () => {
    expect(findItemReviewMeals(itemWith([]), MEALS)).toEqual([])
    expect(findItemReviewMeals(itemWith(['meal-9']), MEALS)).toEqual([])
  })
})
