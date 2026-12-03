import { describe, expect, test } from 'vitest'

import {
  assertConsistentParticipantOperations,
  assertPlanComposition,
  assertStatusMove,
} from './plan-changes.js'
import type { UpdatePlanRequest } from './plans.dto.js'

const first = '0198f2a0-0000-7000-8000-000000000001'
const second = '0198f2a0-0000-7000-8000-000000000002'
const third = '0198f2a0-0000-7000-8000-000000000003'

function operations(changes: Partial<UpdatePlanRequest>): UpdatePlanRequest {
  return { revision: 1, ...changes }
}

describe('assertStatusMove', () => {
  test.each([
    ['DRAFT', 'SAVED'],
    ['DRAFT', 'ARCHIVED'],
    ['SAVED', 'ACTIVE'],
    ['SAVED', 'ARCHIVED'],
    ['ACTIVE', 'ARCHIVED'],
    ['SAVED', 'SAVED'],
  ] as const)('allows %s to %s', (from, to) => {
    expect(() => assertStatusMove(from, to)).not.toThrow()
  })

  test.each([
    ['SAVED', 'DRAFT'],
    ['ACTIVE', 'SAVED'],
    ['ACTIVE', 'DRAFT'],
    ['DRAFT', 'ACTIVE'],
    ['ARCHIVED', 'ACTIVE'],
    ['ARCHIVED', 'DRAFT'],
  ] as const)('rejects %s to %s', (from, to) => {
    expect(() => assertStatusMove(from, to)).toThrowError(
      expect.objectContaining({ code: 'PLAN_STATUS_TRANSITION_INVALID' }),
    )
  })
})

describe('assertPlanComposition', () => {
  test('allows no profile when there is an extra portion', () => {
    expect(() => assertPlanComposition(0, 1, false)).not.toThrow()
  })

  test('rejects a plan without any portion', () => {
    expect(() => assertPlanComposition(0, 0, false)).toThrowError(
      expect.objectContaining({ code: 'PLAN_HAS_NO_PORTIONS' }),
    )
  })

  test('rejects macro fit without a profile', () => {
    expect(() => assertPlanComposition(0, 3, true)).toThrowError(
      expect.objectContaining({ code: 'PLAN_MODE_REQUIRES_PARTICIPANTS' }),
    )
  })
})

describe('assertConsistentParticipantOperations', () => {
  test('returns the participant count after the change', () => {
    expect(
      assertConsistentParticipantOperations(
        operations({
          addParticipantIds: [third],
          removeParticipantIds: [first],
        }),
        [first, second],
      ),
    ).toBe(2)
  })

  test.each([
    [
      'add and remove of one person',
      operations({ addParticipantIds: [first], removeParticipantIds: [first] }),
      'PLAN_PARTICIPANT_OPERATIONS_CONFLICT',
    ],
    [
      'add of a participant that is already in the plan',
      operations({ addParticipantIds: [first] }),
      'PLAN_PARTICIPANT_ALREADY_IN_PLAN',
    ],
    [
      'remove of a person outside the plan',
      operations({ removeParticipantIds: [third] }),
      'PLAN_PARTICIPANT_NOT_IN_PLAN',
    ],
    [
      'override of a person outside the plan',
      operations({ kcalOverrides: [{ personId: third, dailyKcal: 2000 }] }),
      'PLAN_PARTICIPANT_NOT_IN_PLAN',
    ],
    [
      'override of a person removed in the same request',
      operations({
        removeParticipantIds: [first],
        kcalOverrides: [{ personId: first, dailyKcal: 2000 }],
      }),
      'PLAN_PARTICIPANT_NOT_IN_PLAN',
    ],
  ])('rejects %s', (_name, request, code) => {
    expect(() =>
      assertConsistentParticipantOperations(request, [first, second]),
    ).toThrowError(expect.objectContaining({ code }))
  })

  test('accepts an override for a person added in the same request', () => {
    expect(() =>
      assertConsistentParticipantOperations(
        operations({
          addParticipantIds: [third],
          kcalOverrides: [{ personId: third, dailyKcal: 2000 }],
        }),
        [first],
      ),
    ).not.toThrow()
  })

  test('rejects more than twelve participants', () => {
    const existing = Array.from(
      { length: 12 },
      (_, index) =>
        `0198f2a0-0000-7000-8000-0000000001${String(index).padStart(2, '0')}`,
    )
    expect(() =>
      assertConsistentParticipantOperations(
        operations({ addParticipantIds: [first] }),
        existing,
      ),
    ).toThrowError(
      expect.objectContaining({ code: 'PLAN_PARTICIPANT_LIMIT_REACHED' }),
    )
  })
})
