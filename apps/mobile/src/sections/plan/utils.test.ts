import type {
  FilledMenuSlot,
  PlanSummary,
  MenuPool,
  MenuRecipe,
  MenuVariant,
  PlanCandidate,
  ShoppingItemMark,
  ShoppingListItem,
  ShoppingListMeal,
  ShoppingManualItem,
} from '@/api/types'
import { toIsoDate } from '@/utils/dates'

import { EMPTY_MENU_CHOICE, NEUTRAL_MODES } from './constants'
import type {
  DraftPlan,
  PeopleDraft,
  PlanDraft,
  PlanFlowState,
  WhenDraft,
} from './types'
import {
  applySwaps,
  buildCreatePlanBody,
  buildMenuSelection,
  confirmKcalWarning,
  countExcluded,
  createInitialFlowState,
  findItemReviewMeals,
  findMealGaps,
  findMealsToReview,
  findShortfall,
  findSmallPools,
  getFilledSlots,
  getSelectedPersonIds,
  groupShoppingItems,
  groupSlotsByDay,
  hasEmptyMeal,
  hasStoredMealThatNoLongerFits,
  hasUnknownRecipe,
  listPlanDays,
  listShoppablePlans,
  planFlowReducer,
  sortManualItems,
  summarizeDayCalories,
  toMarkBody,
  toSlotKey,
  toSwap,
} from './utils'

const TODAY = new Date(2026, 11, 3)

function draftWith({
  people = {},
  when = {},
}: { people?: Partial<PeopleDraft>; when?: Partial<WhenDraft> } = {}) {
  const { draft } = createInitialFlowState(TODAY)
  return {
    people: { ...draft.people, ...people },
    when: { ...draft.when, ...when },
  } satisfies PlanDraft
}

describe('createInitialFlowState', () => {
  it('starts at the people step with one dinner for today and no limit', () => {
    const { step, draft, result } = createInitialFlowState(TODAY)

    expect(step).toBe('people')
    expect(draft).toEqual({
      people: { participants: {}, hasExtraPortions: false, extraPortions: 1 },
      when: {
        startDate: TODAY,
        days: '1',
        mealTypes: ['DINNER'],
        cookingTime: 'ANY',
      },
    })
    expect(result).toBeNull()
  })
})

describe('planFlowReducer', () => {
  const initial = createInitialFlowState(TODAY)
  const plan: DraftPlan = { id: 'plan-1', revision: 1, participants: [] }
  const people: PeopleDraft = {
    participants: { 'p-1': { isSelected: true, kcal: '' } },
    hasExtraPortions: true,
    extraPortions: 2,
  }
  const threeDays: WhenDraft = { ...initial.draft.when, days: '3' }

  function withMenu(): PlanFlowState {
    const afterPeople = planFlowReducer(initial, {
      type: 'peopleSubmitted',
      people,
    })
    const requested = planFlowReducer(afterPeople, {
      type: 'generateRequested',
      when: threeDays,
    })
    return planFlowReducer(requested, { type: 'planCreated', plan })
  }

  it('goes forward and keeps what each step submitted', () => {
    const state = withMenu()

    expect(state.step).toBe('options')
    expect(state.draft).toEqual({ people, when: threeDays })
    expect(state.result).toEqual({
      plan,
      submittedDraft: { people, when: threeDays },
      choice: EMPTY_MENU_CHOICE,
    })
  })

  it('goes back from the second step and keeps the values typed there', () => {
    const when = { ...initial.draft.when, mealTypes: ['LUNCH' as const] }

    const state = planFlowReducer(
      { ...initial, step: 'when' },
      { type: 'whenBack', when },
    )

    expect(state.step).toBe('people')
    expect(state.draft.when.mealTypes).toEqual(['LUNCH'])
  })

  it('opens the settings over the menu without dropping it', () => {
    const menu = withMenu()

    const state = planFlowReducer(menu, { type: 'settingsOpened' })

    expect(state.step).toBe('people')
    expect(state.result).toBe(menu.result)
  })

  it('closes the settings back to the same menu and the settings it was made with', () => {
    const menu = planFlowReducer(withMenu(), {
      type: 'menuChosen',
      choice: { ...EMPTY_MENU_CHOICE, emphasis: 'VARIETY', day: '2026-12-04' },
    })
    const edited = planFlowReducer(
      planFlowReducer(menu, { type: 'settingsOpened' }),
      { type: 'peopleSubmitted', people: { ...people, extraPortions: 5 } },
    )

    const state = planFlowReducer(edited, { type: 'settingsClosed' })

    expect(state.step).toBe('options')
    expect(state.draft).toEqual({ people, when: threeDays })
    expect(state.result?.choice).toEqual({
      ...EMPTY_MENU_CHOICE,
      emphasis: 'VARIETY',
      day: '2026-12-04',
    })
    expect(state.result?.plan).toBe(plan)
  })

  it('keeps the menu while a new one is only requested', () => {
    const menu = planFlowReducer(withMenu(), { type: 'settingsOpened' })

    const state = planFlowReducer(menu, {
      type: 'generateRequested',
      when: { ...threeDays, cookingTime: '15' },
    })

    expect(state.result).toBe(menu.result)
    expect(state.draft.when.cookingTime).toBe('15')
  })

  it('replaces the menu once the new plan is created', () => {
    const requested = planFlowReducer(
      planFlowReducer(withMenu(), { type: 'settingsOpened' }),
      { type: 'generateRequested', when: { ...threeDays, cookingTime: '15' } },
    )

    const state = planFlowReducer(requested, {
      type: 'planCreated',
      plan: { id: 'plan-2', revision: 1, participants: [] },
    })

    expect(state.result?.plan).toEqual({
      id: 'plan-2',
      revision: 1,
      participants: [],
    })
    expect(state.result?.submittedDraft.when.cookingTime).toBe('15')
    expect(state.result?.choice).toEqual(EMPTY_MENU_CHOICE)
  })

  it('ignores opening or closing the settings while there is no menu', () => {
    expect(planFlowReducer(initial, { type: 'settingsOpened' })).toBe(initial)
    expect(planFlowReducer(initial, { type: 'settingsClosed' })).toBe(initial)
  })

  it('forgets a plan that is gone and returns to the second step', () => {
    const state = planFlowReducer(withMenu(), { type: 'planGone' })

    expect(state.step).toBe('when')
    expect(state.result).toBeNull()
    expect(state.draft.when).toEqual(threeDays)
  })
})

describe('findSmallPools', () => {
  const pool = (
    mealType: MenuPool['mealType'],
    eligibleCount: number,
  ): MenuPool => ({
    mealType,
    consideredCount: 10,
    eligibleCount,
    excluded: [],
  })
  const filled = (mealDate: string, mealType: MenuPool['mealType']) => ({
    mealDate,
    mealType,
    status: 'FILLED' as const,
    locked: false,
    candidateId: 'recipe-1',
    servingsNeeded: 1,
    portions: [],
    warnings: [],
  })
  const variant: MenuVariant = {
    emphasis: 'BALANCED',
    slots: [
      filled('2026-12-07', 'DINNER'),
      filled('2026-12-08', 'DINNER'),
      filled('2026-12-09', 'DINNER'),
      filled('2026-12-07', 'LUNCH'),
    ],
    warnings: [],
  }

  it('names a meal type with fewer fitting recipes than meals, and only that one', () => {
    expect(
      findSmallPools([pool('DINNER', 2), pool('LUNCH', 1)], variant),
    ).toEqual([pool('DINNER', 2)])
  })

  it('leaves out a meal type with enough recipes or with none at all', () => {
    expect(
      findSmallPools([pool('DINNER', 3), pool('LUNCH', 0)], variant),
    ).toEqual([])
  })
})

describe('countExcluded', () => {
  const pools: MenuPool[] = [
    {
      mealType: 'LUNCH',
      consideredCount: 5,
      eligibleCount: 1,
      excluded: [{ reason: 'TOO_SLOW', count: 3 }],
    },
    {
      mealType: 'DINNER',
      consideredCount: 6,
      eligibleCount: 2,
      excluded: [
        { reason: 'TOO_SLOW', count: 2 },
        { reason: 'BLOCKED_BY_RESTRICTION', count: 1 },
      ],
    },
  ]

  it('adds one reason over all meal types and gives zero for a missing one', () => {
    expect(countExcluded(pools, 'TOO_SLOW')).toBe(5)
    expect(countExcluded(pools, 'BLOCKED_BY_RESTRICTION')).toBe(1)
    expect(countExcluded(pools, 'NEEDS_VERIFICATION')).toBe(0)
  })

  it('gives zero without any pool', () => {
    expect(countExcluded([], 'TOO_SLOW')).toBe(0)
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
  it('builds a request for one dinner for the selected people with neutral modes', () => {
    const body = buildCreatePlanBody(
      draftWith({
        people: {
          participants: {
            a: { isSelected: true, kcal: '' },
            b: { isSelected: false, kcal: '' },
          },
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
      modes: NEUTRAL_MODES,
      extraPortions: 0,
    })
  })

  it('sends an override only for a selected person with a value', () => {
    const body = buildCreatePlanBody(
      draftWith({
        people: {
          participants: {
            a: { isSelected: true, kcal: ' 1800 ' },
            b: { isSelected: true, kcal: '' },
            c: { isSelected: false, kcal: '1500' },
          },
        },
      }),
    )

    expect(body.kcalOverrides).toEqual([{ personId: 'a', dailyKcal: 1800 }])
  })

  it('sends extra portions only when the toggle is on', () => {
    expect(
      buildCreatePlanBody(
        draftWith({ people: { hasExtraPortions: false, extraPortions: 4 } }),
      ).extraPortions,
    ).toBe(0)
    expect(
      buildCreatePlanBody(
        draftWith({ people: { hasExtraPortions: true, extraPortions: 4 } }),
      ).extraPortions,
    ).toBe(4)
  })

  it.each([
    ['ANY', null],
    ['15', 15],
    ['30', 30],
    ['45', 45],
  ] as const)(
    'sends the cooking time %s as a limit of %s minutes and nothing else',
    (cookingTime, maxCookingMinutes) => {
      expect(
        buildCreatePlanBody(draftWith({ when: { cookingTime } })).modes,
      ).toEqual({ ...NEUTRAL_MODES, maxCookingMinutes })
    },
  )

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

describe('findMealGaps', () => {
  it('lists the meals of the plan without a dish, day by day from breakfast to snack', () => {
    expect(
      findMealGaps(
        ['2026-12-07', '2026-12-08'],
        ['DINNER', 'BREAKFAST'],
        [
          { mealDate: '2026-12-07', mealType: 'BREAKFAST' },
          { mealDate: '2026-12-08', mealType: 'DINNER' },
        ],
      ),
    ).toEqual([
      { mealDate: '2026-12-07', mealType: 'DINNER' },
      { mealDate: '2026-12-08', mealType: 'BREAKFAST' },
    ])
  })

  it('finds no gap in a full plan', () => {
    expect(
      findMealGaps(
        ['2026-12-07'],
        ['LUNCH'],
        [{ mealDate: '2026-12-07', mealType: 'LUNCH' }],
      ),
    ).toEqual([])
  })
})

describe('shopping list review helpers', () => {
  function shoppingMeal(mealId: string, required: boolean): ShoppingListMeal {
    return {
      mealId,
      mealDate: '2026-12-07',
      mealType: 'DINNER',
      title: 'Lentil soup',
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
      images: [],
      foodKey: 'rice',
      form: 'RAW',
      name: 'Rice',
      department: 'GRAINS_PASTA_LEGUMES',
      requiredG: 200,
      optionalG: 0,
      unmeasured: false,
      mealIds: ['meal-1', 'meal-2', 'meal-3'],
      reviewMealIds,
      labelCheckMealIds: [],
      contributions: [],
      mark: null,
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

describe('menu variant helpers', () => {
  function filled(
    mealDate: string,
    mealType: FilledMenuSlot['mealType'],
    candidateId: string,
  ): FilledMenuSlot {
    return {
      mealDate,
      mealType,
      status: 'FILLED',
      locked: false,
      candidateId,
      servingsNeeded: 2,
      portions: [],
      warnings: [],
    }
  }

  const VARIANT: MenuVariant = {
    emphasis: 'BALANCED',
    slots: [
      filled('2026-12-07', 'LUNCH', 'recipe-1'),
      {
        mealDate: '2026-12-07',
        mealType: 'DINNER',
        status: 'UNFILLED',
        reason: 'NO_ELIGIBLE_RECIPE',
      },
      filled('2026-12-08', 'DINNER', 'recipe-2'),
    ],
    warnings: [],
  }

  it('keeps only the filled slots', () => {
    expect(
      getFilledSlots(VARIANT).map(({ candidateId }) => candidateId),
    ).toEqual(['recipe-1', 'recipe-2'])
  })

  it('selects only the filled slots and names the recipe of each', () => {
    expect(buildMenuSelection(VARIANT)).toEqual([
      { mealDate: '2026-12-07', mealType: 'LUNCH', candidateId: 'recipe-1' },
      { mealDate: '2026-12-08', mealType: 'DINNER', candidateId: 'recipe-2' },
    ])
  })

  it('selects nothing from a variant without a filled slot', () => {
    const empty: MenuVariant = {
      emphasis: 'VARIETY',
      slots: [
        {
          mealDate: '2026-12-07',
          mealType: 'DINNER',
          status: 'UNFILLED',
          reason: 'NO_ELIGIBLE_RECIPE',
        },
      ],
      warnings: [],
    }

    expect(buildMenuSelection(empty)).toEqual([])
  })

  it('groups the slots by day in the order they come, empty slots included', () => {
    const days = groupSlotsByDay(VARIANT)

    expect(days.map(({ mealDate }) => mealDate)).toEqual([
      '2026-12-07',
      '2026-12-08',
    ])
    expect(days.map(({ slots }) => slots.length)).toEqual([2, 1])
  })

  function variantWith(...slots: MenuVariant['slots']): MenuVariant {
    return { emphasis: 'BALANCED', slots, warnings: [] }
  }

  const LOCKED_MISMATCH: MenuVariant['slots'][number] = {
    mealDate: '2026-12-07',
    mealType: 'DINNER',
    status: 'UNFILLED',
    reason: 'LOCKED_RECIPE_NOT_ELIGIBLE',
  }

  it('tells a stored meal that no longer fits from a meal without a recipe', () => {
    const noRecipe = variantWith(
      VARIANT.slots[1] as MenuVariant['slots'][number],
    )

    expect(hasStoredMealThatNoLongerFits(variantWith(LOCKED_MISMATCH))).toBe(
      true,
    )
    expect(hasStoredMealThatNoLongerFits(noRecipe)).toBe(false)
    expect(hasEmptyMeal(noRecipe)).toBe(true)
    expect(hasEmptyMeal(variantWith(LOCKED_MISMATCH))).toBe(false)
    expect(hasEmptyMeal(variantWith(filled('2026-12-07', 'LUNCH', 'r')))).toBe(
      false,
    )
  })

  it('finds a filled slot whose recipe is not in the list of recipes', () => {
    const recipe: MenuRecipe = {
      images: [],
      recipeId: 'recipe-rice',
      recipeVersionId: 'recipe-1',
      kcalPerServing: 400,
      slug: 'rice',
      version: 1,
      title: 'Rice',
      cuisine: 'Any',
      totalMinutes: 20,
    }
    const known = new Map([['recipe-1', recipe]])

    expect(
      hasUnknownRecipe(
        variantWith(filled('2026-12-07', 'LUNCH', 'recipe-1')),
        known,
      ),
    ).toBe(false)
    expect(
      hasUnknownRecipe(
        variantWith(filled('2026-12-07', 'LUNCH', 'recipe-9')),
        known,
      ),
    ).toBe(true)
    expect(hasUnknownRecipe(variantWith(LOCKED_MISMATCH), new Map())).toBe(
      false,
    )
  })

  describe('swaps', () => {
    const RECIPE: MenuRecipe = {
      images: [],
      recipeId: 'recipe-stew',
      recipeVersionId: 'recipe-9',
      slug: 'stew',
      version: 1,
      title: 'Stew',
      cuisine: 'Any',
      totalMinutes: 20,
      kcalPerServing: 300,
    }
    const CANDIDATE: PlanCandidate = {
      candidateId: 'recipe-9',
      recipe: RECIPE,
      servingsNeeded: 3,
      extraPortions: 1,
      portions: [],
      warnings: [],
    }

    it('builds an unlocked filled slot from a candidate', () => {
      const slot = { mealDate: '2026-12-07', mealType: 'DINNER' } as const

      expect(toSwap(slot, CANDIDATE)).toEqual({
        slot: {
          ...filled('2026-12-07', 'DINNER', 'recipe-9'),
          servingsNeeded: 3,
        },
        recipe: RECIPE,
      })
    })

    it('replaces only the swapped slots, an empty one included', () => {
      const lunch = { mealDate: '2026-12-07', mealType: 'LUNCH' } as const
      const dinner = { mealDate: '2026-12-07', mealType: 'DINNER' } as const

      const swapped = applySwaps(VARIANT, {
        [toSlotKey(lunch)]: toSwap(lunch, CANDIDATE),
        [toSlotKey(dinner)]: toSwap(dinner, CANDIDATE),
      })

      expect(
        getFilledSlots(swapped).map(({ candidateId }) => candidateId),
      ).toEqual(['recipe-9', 'recipe-9', 'recipe-2'])
      expect(swapped.warnings).toEqual([
        {
          code: 'REPEATED_RECIPE',
          recipeId: 'recipe-9',
          slots: [lunch, dinner],
        },
      ])
      expect(VARIANT.slots[0]).toMatchObject({ candidateId: 'recipe-1' })
    })

    it('drops a repeat warning that a swap removed', () => {
      const repeated: MenuVariant = {
        emphasis: 'REUSE',
        slots: [
          filled('2026-12-07', 'LUNCH', 'recipe-1'),
          filled('2026-12-08', 'LUNCH', 'recipe-1'),
        ],
        warnings: [
          {
            code: 'REPEATED_RECIPE',
            recipeId: 'recipe-1',
            slots: [
              { mealDate: '2026-12-07', mealType: 'LUNCH' },
              { mealDate: '2026-12-08', mealType: 'LUNCH' },
            ],
          },
        ],
      }
      const lunch = { mealDate: '2026-12-08', mealType: 'LUNCH' } as const

      expect(
        applySwaps(repeated, { [toSlotKey(lunch)]: toSwap(lunch, CANDIDATE) })
          .warnings,
      ).toEqual([])
    })

    it('keeps the variant as it is without swaps', () => {
      expect(applySwaps(VARIANT, {})).toEqual(VARIANT)
    })
  })
})

describe('listShoppablePlans', () => {
  const TODAY_OF_PLANS = new Date(2026, 11, 8)
  function planWith(changes: Partial<PlanSummary> = {}): PlanSummary {
    return {
      id: 'plan-1',
      label: null,
      status: 'SAVED',
      periodStart: '2026-12-07',
      days: 3,
      timezone: 'Europe/Kyiv',
      participantCount: 2,
      mealCount: 3,
      extraPortions: 0,
      revision: 4,
      createdAt: '2026-12-06T10:00:00.000Z',
      updatedAt: '2026-12-06T10:00:00.000Z',
      ...changes,
    }
  }

  it('puts the saved plan whose days include today first, then the later ones by date', () => {
    const current = planWith({ id: 'now', periodStart: '2026-12-07' })
    const later = planWith({ id: 'later', periodStart: '2026-12-14' })
    const soon = planWith({ id: 'soon', periodStart: '2026-12-10' })

    expect(listShoppablePlans([later, current, soon], TODAY_OF_PLANS)).toEqual([
      current,
      soon,
      later,
    ])
  })

  it('counts the last day of a plan as current', () => {
    const endsToday = planWith({ periodStart: '2026-12-06', days: 3 })

    expect(listShoppablePlans([endsToday], TODAY_OF_PLANS)).toEqual([endsToday])
  })

  it('skips drafts and past plans', () => {
    expect(
      listShoppablePlans(
        [
          planWith({ status: 'DRAFT', periodStart: '2026-12-08' }),
          planWith({ periodStart: '2026-12-01', days: 3 }),
        ],
        TODAY_OF_PLANS,
      ),
    ).toEqual([])
  })
})

describe('shopping marks', () => {
  function shoppingItem(
    foodKey: string,
    changes: Partial<ShoppingListItem> = {},
  ): ShoppingListItem {
    return {
      foodKey,
      images: [],
      form: 'RAW',
      name: foodKey,
      department: 'PRODUCE',
      requiredG: 300,
      optionalG: 0,
      unmeasured: false,
      mealIds: ['meal-1'],
      reviewMealIds: [],
      labelCheckMealIds: [],
      contributions: [],
      mark: null,
      ...changes,
    }
  }

  function settledMark(
    changes: Partial<ShoppingItemMark> = {},
  ): ShoppingItemMark {
    return {
      state: 'COLLECTED',
      requiredG: 300,
      optionalG: 0,
      markedAt: '2026-12-22T10:00:00.000Z',
      revision: 1,
      moreRequiredG: 0,
      moreOptionalG: 0,
      ...changes,
    }
  }

  it('lists the sections in store order and leaves out empty ones', () => {
    const { departments } = groupShoppingItems([
      shoppingItem('oil', { department: 'PANTRY' }),
      shoppingItem('pear'),
      shoppingItem('apple'),
    ])

    expect(
      departments.map(({ department, items }) => [
        department,
        items.map(({ foodKey }) => foodKey),
      ]),
    ).toEqual([
      ['PRODUCE', ['pear', 'apple']],
      ['PANTRY', ['oil']],
    ])
  })

  it('moves only settled marks to their state and keeps short or reviewed food to buy', () => {
    const { departments, done } = groupShoppingItems([
      shoppingItem('bought', { mark: settledMark() }),
      shoppingItem('home', { mark: settledMark({ state: 'ALREADY_HAVE' }) }),
      shoppingItem('short', { mark: settledMark({ moreOptionalG: 5 }) }),
      shoppingItem('review', {
        mark: settledMark(),
        reviewMealIds: ['meal-1'],
      }),
    ])

    expect(
      departments.flatMap(({ items }) => items).map(({ foodKey }) => foodKey),
    ).toEqual(['short', 'review'])
    expect(
      done.map(({ state, items }) => [
        state,
        items.map(({ foodKey }) => foodKey),
      ]),
    ).toEqual([
      ['COLLECTED', ['bought']],
      ['ALREADY_HAVE', ['home']],
    ])
  })

  it('keeps food of a section or state this build does not know on the list', () => {
    const unknownDepartment = shoppingItem('new-section')
    const unknownState = shoppingItem('new-state', { mark: settledMark() })
    Object.assign(unknownDepartment, { department: 'FROZEN_FOODS' })
    Object.assign(unknownState, {
      mark: { ...settledMark(), state: 'SAVED_FOR_LATER' },
    })

    const { departments, done } = groupShoppingItems([
      unknownDepartment,
      unknownState,
    ])

    expect(departments).toEqual([
      { department: 'PRODUCE', items: [unknownState] },
      { department: 'OTHER', items: [unknownDepartment] },
    ])
    expect(done).toEqual([])
  })

  it('finds a shortfall only for bought or at-home food that falls short', () => {
    expect(findShortfall(shoppingItem('none'))).toBeNull()
    expect(
      findShortfall(shoppingItem('fine', { mark: settledMark() })),
    ).toBeNull()
    expect(
      findShortfall(
        shoppingItem('skip', {
          mark: settledMark({ state: 'EXCLUDED', moreRequiredG: 10 }),
        }),
      ),
    ).toBeNull()
    expect(
      findShortfall(
        shoppingItem('short', { mark: settledMark({ moreRequiredG: 10 }) }),
      ),
    ).toMatchObject({ moreRequiredG: 10 })
  })

  it('sends the amounts shown and the revision of the mark', () => {
    expect(toMarkBody(shoppingItem('new'), 'EXCLUDED')).toEqual({
      state: 'EXCLUDED',
      requiredG: 300,
      optionalG: 0,
      revision: null,
    })
    expect(
      toMarkBody(
        shoppingItem('old', { mark: settledMark({ revision: 4 }) }),
        'COLLECTED',
      ),
    ).toMatchObject({ revision: 4 })
  })

  it('puts own items that are still to buy first', () => {
    const item = (id: string, collected: boolean): ShoppingManualItem => ({
      id,
      name: id,
      quantity: null,
      collected,
      revision: 1,
      createdAt: '2026-12-22T10:00:00.000Z',
    })

    expect(
      sortManualItems([item('a', true), item('b', false), item('c', true)]).map(
        ({ id }) => id,
      ),
    ).toEqual(['b', 'a', 'c'])
  })
})

describe('summarizeDayCalories', () => {
  function person(personId: string, dailyKcal: number) {
    return {
      personId,
      name: personId,
      effectiveTargets: { dailyKcal, proteinG: null, fatG: null, carbsG: null },
    }
  }

  function portion(
    personId: string,
    targetKcal: number,
    kcal: number,
    bound: 'MIN' | 'MAX' | null = null,
  ) {
    return { personId, targetKcal, kcal, bound }
  }

  it('keeps the goal, the planned part and the portions apart', () => {
    const [summary] = summarizeDayCalories(
      [person('anna', 2000)],
      [
        portion('anna', 500, 450),
        portion('anna', 700, 750),
        portion('anna', 600, 600),
      ],
    )

    expect(summary).toEqual({
      personId: 'anna',
      name: 'anna',
      dailyKcal: 2000,
      plannedKcal: 1800,
      plannedPercent: 90,
      portionsKcal: 1800,
      hasBoundedPortion: false,
    })
  })

  it('counts only the meals that have a dish', () => {
    const [summary] = summarizeDayCalories(
      [person('anna', 2000)],
      [portion('anna', 600, 625)],
    )

    expect(summary).toMatchObject({
      plannedKcal: 600,
      plannedPercent: 30,
      portionsKcal: 625,
    })
  })

  it('uses the goal of each person and leaves out a person without a portion', () => {
    const summaries = summarizeDayCalories(
      [person('anna', 2000), person('ben', 2600), person('cleo', 1800)],
      [portion('anna', 600, 600), portion('ben', 780, 800)],
    )

    expect(
      summaries.map(({ personId, plannedPercent }) => [
        personId,
        plannedPercent,
      ]),
    ).toEqual([
      ['anna', 30],
      ['ben', 30],
    ])
  })

  it('says when a portion is held at its smallest or largest size', () => {
    const [summary] = summarizeDayCalories(
      [person('anna', 3200)],
      [portion('anna', 1120, 1000, 'MAX')],
    )

    expect(summary).toMatchObject({
      plannedKcal: 1120,
      portionsKcal: 1000,
      hasBoundedPortion: true,
    })
  })

  it('gives nothing for a day without a dish', () => {
    expect(summarizeDayCalories([person('anna', 2000)], [])).toEqual([])
  })
})
