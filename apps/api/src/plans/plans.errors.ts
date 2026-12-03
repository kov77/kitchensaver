import { ApiException } from '../common/api-exception.js'

export function planNotFound() {
  return new ApiException(404, 'PLAN_NOT_FOUND', 'Plan not found')
}

export function planArchived() {
  return new ApiException(
    409,
    'PLAN_ARCHIVED',
    'An archived plan cannot be changed',
  )
}

export function planRevisionConflict(currentRevision: number) {
  return new ApiException(
    409,
    'PLAN_REVISION_CONFLICT',
    'The plan was changed by another request; reload it and try again',
    { currentRevision },
  )
}

export function participantNotInPlan(personId: string) {
  return new ApiException(
    422,
    'PLAN_PARTICIPANT_NOT_IN_PLAN',
    'The person is not a participant of this plan',
    { personId },
  )
}
