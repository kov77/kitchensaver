import { toIsoDate } from '@/utils/dates'

import { DEFAULT_MODES } from './constants'
import type { PlanCandidate } from '@/api/types'

import type { DraftPlan, PlanDraft } from './types'
import {
  buildCreatePlanBody,
  collectAllergens,
  confirmKcalWarning,
  countExcluded,
  createInitialFlowState,
  describeAllergens,
  getFirstSlot,
  getSelectedPersonIds,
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

function candidateWithBadges(
  badges: Partial<PlanCandidate['portions'][number]['badge']>[],
): PlanCandidate {
  return {
    candidateId: 'c-1',
    recipe: {
      recipeVersionId: 'c-1',
      slug: 'dish',
      version: 1,
      title: 'Dish',
      cuisine: 'Any',
      totalMinutes: 20,
    },
    servingsNeeded: badges.length,
    extraPortions: 0,
    warnings: [],
    portions: badges.map((badge, index) => ({
      personId: `p-${index}`,
      name: `Person ${index}`,
      factor: 1,
      kcal: 500,
      targetKcal: 500,
      deviationRatio: 0,
      bound: null,
      verdict: 'NO_KNOWN_CONFLICT' as const,
      badge: {
        allergens: [],
        mayContainAllergens: [],
        possibleAllergens: [],
        unverifiedIngredientIds: [],
        ...badge,
      },
    })),
  }
}

describe('collectAllergens', () => {
  it('joins the badges of all portions without repeating a code', () => {
    const result = collectAllergens(
      candidateWithBadges([
        { allergens: ['MILK', 'EGG'], mayContainAllergens: ['SOY'] },
        { allergens: ['MILK'], possibleAllergens: ['WHEAT'] },
      ]),
    )

    expect(result).toEqual({
      contains: ['MILK', 'EGG'],
      mayContain: ['SOY'],
      possible: ['WHEAT'],
      hasUnverified: false,
    })
  })

  it('reports unverified ingredients of any portion', () => {
    const result = collectAllergens(
      candidateWithBadges([{}, { unverifiedIngredientIds: ['ingredient-1'] }]),
    )

    expect(result.hasUnverified).toBe(true)
  })

  it('has nothing to report for extra portions only', () => {
    expect(collectAllergens(candidateWithBadges([]))).toEqual({
      contains: [],
      mayContain: [],
      possible: [],
      hasUnverified: false,
    })
  })
})

describe('describeAllergens', () => {
  it('names known allergens and keeps an unknown code visible', () => {
    expect(describeAllergens(['MILK', 'NEW_CODE'])).toBe('Milk, NEW_CODE')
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
