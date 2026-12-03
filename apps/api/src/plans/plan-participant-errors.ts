import { ApiException } from '../common/api-exception.js'
import type { PersonForPlanning } from '../people/types.js'

export function personNotReady({ id, readiness }: PersonForPlanning) {
  return new ApiException(
    422,
    'PERSON_NOT_READY',
    'The person cannot join a plan yet',
    { personId: id, reasons: readiness.reasons },
  )
}

export function personArchived({ id }: PersonForPlanning) {
  return new ApiException(
    422,
    'PERSON_ARCHIVED',
    'An archived person cannot join a plan',
    { personId: id },
  )
}
