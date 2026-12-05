import type { PersonRestrictions } from '@kitchensaver/nutrition'
import { describe, expect, test } from 'vitest'

import type { PersonForPlanning } from '../people/types.js'
import {
  restrictionsOf,
  mergeRestrictions,
  snapshotRestrictions,
  toCandidateParticipant,
} from './plan-candidate-input.js'

const GOAL = {
  mode: 'MANUAL',
  goalType: 'CUSTOM',
  dailyKcal: 2000,
  proteinG: 100,
  fatG: 70,
  carbsG: 243,
  maintenanceKcal: null,
  goalRevision: 1,
}

const SNAPSHOT_RESTRICTIONS = {
  allergyStatus: 'HAS_ALLERGIES',
  allergies: [
    { allergenCode: 'PEANUT', customLabel: null, normalizedLabel: '' },
    { allergenCode: 'OTHER', customLabel: 'Kiwi', normalizedLabel: 'kiwi' },
  ],
  exclusions: [{ ingredientName: 'Cilantro', normalizedName: 'cilantro' }],
}

const PREFERENCES = {
  preferences: [
    { ingredientName: 'Broccoli', normalizedName: 'broccoli', rating: 2 },
  ],
}

function livePerson(
  changes: Partial<PersonForPlanning> = {},
): PersonForPlanning {
  return {
    id: 'person-1',
    name: 'Anna',
    age: 30,
    isArchived: false,
    readiness: { ready: true, reasons: [] },
    goal: null,
    bodyParameters: null,
    allergyStatus: 'HAS_ALLERGIES',
    allergies: [],
    exclusions: [],
    preferences: [],
    ...changes,
  }
}

function restrictions(
  changes: Partial<PersonRestrictions>,
): PersonRestrictions {
  return { allergyStatus: 'NONE', allergies: [], exclusions: [], ...changes }
}

describe('snapshotRestrictions', () => {
  test('turns the stored snapshot into restrictions with plain labels', () => {
    expect(snapshotRestrictions(SNAPSHOT_RESTRICTIONS)).toEqual({
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [
        { allergenCode: 'PEANUT', label: '' },
        { allergenCode: 'OTHER', label: 'Kiwi' },
      ],
      exclusions: ['Cilantro'],
    })
  })

  test('refuses a snapshot that cannot be read', () => {
    expect(() => snapshotRestrictions({ allergyStatus: 'none' })).toThrow()
  })
})

describe('restrictionsOf', () => {
  test('reads the allergies and exclusions of the current profile', () => {
    const result = restrictionsOf(
      livePerson({
        allergies: [
          {
            id: 'a',
            personProfileId: 'person-1',
            allergenCode: 'MILK',
            customLabel: null,
            normalizedLabel: '',
            createdAt: new Date(0),
          },
        ],
        exclusions: [
          {
            id: 'e',
            personProfileId: 'person-1',
            ingredientName: 'Mushrooms',
            normalizedName: 'mushrooms',
            createdAt: new Date(0),
          },
        ],
      }),
    )

    expect(result).toEqual({
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [{ allergenCode: 'MILK', label: '' }],
      exclusions: ['Mushrooms'],
    })
  })
})

describe('mergeRestrictions', () => {
  test.each([
    ['NONE', 'NONE', 'NONE'],
    ['NONE', 'HAS_ALLERGIES', 'HAS_ALLERGIES'],
    ['HAS_ALLERGIES', 'NONE', 'HAS_ALLERGIES'],
    ['HAS_ALLERGIES', 'HAS_ALLERGIES', 'HAS_ALLERGIES'],
    ['NONE', 'UNKNOWN', 'UNKNOWN'],
    ['UNKNOWN', 'HAS_ALLERGIES', 'UNKNOWN'],
    ['UNKNOWN', 'UNKNOWN', 'UNKNOWN'],
    ['NONE', null, null],
    [null, 'UNKNOWN', null],
  ] as const)(
    'takes the strictest allergy answer of %s and %s: %s',
    (first, second, expected) => {
      const merged = mergeRestrictions(
        restrictions({ allergyStatus: first }),
        restrictions({ allergyStatus: second }),
      )

      expect(merged.allergyStatus).toBe(expected)
    },
  )

  test('keeps every allergy and every exclusion of both sides once', () => {
    const merged = mergeRestrictions(
      restrictions({
        allergies: [
          { allergenCode: 'PEANUT', label: '' },
          { allergenCode: 'OTHER', label: 'Kiwi' },
        ],
        exclusions: ['Cilantro', 'Mushrooms'],
      }),
      restrictions({
        allergies: [
          { allergenCode: 'PEANUT', label: '' },
          { allergenCode: 'OTHER', label: ' kiwi ' },
          { allergenCode: 'MILK', label: '' },
        ],
        exclusions: ['cilantro', 'Olives'],
      }),
    )

    expect(merged.allergies).toEqual([
      { allergenCode: 'PEANUT', label: '' },
      { allergenCode: 'OTHER', label: ' kiwi ' },
      { allergenCode: 'MILK', label: '' },
    ])
    expect(merged.exclusions).toEqual(['cilantro', 'Mushrooms', 'Olives'])
  })

  test('never drops what one side forbids', () => {
    const merged = mergeRestrictions(
      restrictions({ exclusions: ['Cilantro'] }),
      restrictions({ exclusions: [] }),
    )

    expect(merged.exclusions).toEqual(['Cilantro'])
  })
})

describe('toCandidateParticipant', () => {
  const stored = {
    personId: 'person-1',
    goalSnapshot: GOAL,
    restrictionsSnapshot: SNAPSHOT_RESTRICTIONS,
    preferencesSnapshot: PREFERENCES,
    dailyKcalOverride: null,
  }

  test('uses the goal of the snapshot and the preferences as soft ratings', () => {
    const participant = toCandidateParticipant(stored, livePerson())

    expect(participant).toMatchObject({
      personId: 'person-1',
      dailyKcal: 2000,
      preferences: [{ name: 'Broccoli', rating: 2 }],
    })
  })

  test('uses the calorie override of the plan instead of the goal', () => {
    const participant = toCandidateParticipant(
      { ...stored, dailyKcalOverride: 1500 },
      livePerson(),
    )

    expect(participant.dailyKcal).toBe(1500)
  })

  test('adds what the live profile forbids to what the snapshot forbids', () => {
    const participant = toCandidateParticipant(
      stored,
      livePerson({
        exclusions: [
          {
            id: 'e',
            personProfileId: 'person-1',
            ingredientName: 'Mushrooms',
            normalizedName: 'mushrooms',
            createdAt: new Date(0),
          },
        ],
      }),
    )

    expect(participant.restrictions.exclusions).toEqual([
      'Cilantro',
      'Mushrooms',
    ])
    expect(participant.restrictions.allergies).toHaveLength(2)
  })

  test('refuses a participant that has no live profile', () => {
    expect(() => toCandidateParticipant(stored, undefined)).toThrow(
      'no live profile',
    )
  })

  test('refuses a snapshot that cannot be read', () => {
    expect(() =>
      toCandidateParticipant(
        { ...stored, goalSnapshot: { dailyKcal: 'a lot' } },
        livePerson(),
      ),
    ).toThrow()
  })
})
