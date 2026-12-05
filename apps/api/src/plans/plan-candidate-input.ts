import {
  normalizeName,
  type AllergenCode,
  type AllergyStatus,
  type CandidateParticipant,
  type PersonRestrictions,
} from '@kitchensaver/nutrition'

import type { Prisma } from '../generated/prisma/client.js'
import type { PersonForPlanning } from '../people/types.js'
import { effectiveTargets } from './plan-kcal.js'
import {
  goalSnapshotSchema,
  preferencesSnapshotSchema,
  restrictionsSnapshotSchema,
} from './plan-snapshots.js'

export interface StoredParticipant {
  personId: string
  goalSnapshot: Prisma.JsonValue
  restrictionsSnapshot: Prisma.JsonValue
  preferencesSnapshot: Prisma.JsonValue
  dailyKcalOverride: number | null
}

interface RestrictionsSource {
  allergyStatus: AllergyStatus | null
  allergies: { allergenCode: AllergenCode; customLabel: string | null }[]
  exclusions: { ingredientName: string }[]
}

export function restrictionsOf({
  allergyStatus,
  allergies,
  exclusions,
}: RestrictionsSource): PersonRestrictions {
  return {
    allergyStatus,
    allergies: allergies.map(({ allergenCode, customLabel }) => ({
      allergenCode,
      label: customLabel ?? '',
    })),
    exclusions: exclusions.map(({ ingredientName }) => ingredientName),
  }
}

export function snapshotRestrictions(snapshot: Prisma.JsonValue) {
  return restrictionsOf(restrictionsSnapshotSchema.parse(snapshot))
}

function strictestStatus(
  statuses: readonly (AllergyStatus | null)[],
): AllergyStatus | null {
  if (statuses.includes(null)) return null
  if (statuses.includes('UNKNOWN')) return 'UNKNOWN'
  return statuses.includes('HAS_ALLERGIES') ? 'HAS_ALLERGIES' : 'NONE'
}

function uniqueBy<Item>(items: readonly Item[], keyOf: (item: Item) => string) {
  return [...new Map(items.map((item) => [keyOf(item), item])).values()]
}

export function mergeRestrictions(
  first: PersonRestrictions,
  second: PersonRestrictions,
): PersonRestrictions {
  return {
    allergyStatus: strictestStatus([first.allergyStatus, second.allergyStatus]),
    allergies: uniqueBy(
      [...first.allergies, ...second.allergies],
      ({ allergenCode, label }) => `${allergenCode}|${normalizeName(label)}`,
    ),
    exclusions: uniqueBy([...first.exclusions, ...second.exclusions], (name) =>
      normalizeName(name),
    ),
  }
}

export function toCandidateParticipant(
  stored: StoredParticipant,
  live: PersonForPlanning | undefined,
): CandidateParticipant {
  if (!live) throw new Error('A participant of the plan has no live profile')
  const goal = goalSnapshotSchema.parse(stored.goalSnapshot)
  const { preferences } = preferencesSnapshotSchema.parse(
    stored.preferencesSnapshot,
  )
  return {
    personId: stored.personId,
    dailyKcal: effectiveTargets(goal, stored.dailyKcalOverride).dailyKcal,
    restrictions: mergeRestrictions(
      snapshotRestrictions(stored.restrictionsSnapshot),
      restrictionsOf(live),
    ),
    preferences: preferences.map(({ ingredientName, rating }) => ({
      name: ingredientName,
      rating,
    })),
  }
}
