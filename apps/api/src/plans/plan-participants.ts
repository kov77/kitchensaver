import { personNotFound } from '../people/people.errors.js'
import type { PersonForPlanning } from '../people/types.js'
import { maintenanceKcalFor } from '../nutrition-goals/goal-calculation.js'
import { PLAN_SNAPSHOT_SCHEMA_VERSION } from './constants.js'
import { personArchived, personNotReady } from './plan-participant-errors.js'
import {
  type KcalOverrideFields,
  type KcalOverrideInput,
  resolveKcalOverride,
} from './plan-kcal.js'
import { buildSnapshots } from './plan-snapshots.js'

export function buildParticipantRow(
  person: PersonForPlanning,
  overrideInput: KcalOverrideInput | undefined,
) {
  if (person.isArchived) throw personArchived(person)
  if (!person.readiness.ready) throw personNotReady(person)
  const { goal, age, bodyParameters } = person
  const maintenanceKcal =
    goal?.estimatedMaintenanceKcal ?? maintenanceKcalFor(age, bodyParameters)
  const override: KcalOverrideFields = overrideInput
    ? resolveKcalOverride(person.id, overrideInput, maintenanceKcal)
    : { dailyKcalOverride: null, kcalWarningConfirmedFor: null }
  return {
    personId: person.id,
    snapshotSchemaVersion: PLAN_SNAPSHOT_SCHEMA_VERSION,
    ...buildSnapshots(person, maintenanceKcal),
    ...override,
  }
}

export function buildParticipantRows(
  people: PersonForPlanning[],
  personIds: string[],
  overrides: Map<string, KcalOverrideInput>,
) {
  const peopleById = new Map(people.map((person) => [person.id, person]))
  return personIds.map((personId) => {
    const person = peopleById.get(personId)
    if (!person) throw personNotFound()
    return buildParticipantRow(person, overrides.get(personId))
  })
}
