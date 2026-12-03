import { toIsoDate } from '@/utils/dates'

import { DEFAULT_MODES } from './constants'
import type { PlanDraft } from './types'
import {
  buildCreatePlanBody,
  confirmKcalWarning,
  createInitialFlowState,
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
