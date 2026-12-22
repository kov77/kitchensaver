import { ApiException } from '../common/api-exception.js'
import type { PersonRemovalPreviewDto } from './person-removal.dto.js'
import type { ShoppingManualItemDto } from './plan-shopping-items.dto.js'
import type { ShoppingMarkDto } from './plan-shopping-marks.dto.js'

export function personRemovalChanged(preview: PersonRemovalPreviewDto) {
  return new ApiException(
    409,
    'PERSON_REMOVAL_CHANGED',
    'The plans of this person changed; review the new consequences',
    { preview },
  )
}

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

export function planNotDraft(status: string) {
  return new ApiException(
    409,
    'PLAN_NOT_DRAFT',
    'Only a draft can be discarded; archive a saved plan instead',
    { status },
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

export function slotOutsidePlan() {
  return new ApiException(
    422,
    'PLAN_SLOT_NOT_IN_PLAN',
    'The day or the meal type is not part of this plan',
  )
}

export function candidateNotAvailable(
  reason?: string,
  slot?: { mealDate: string; mealType: string },
) {
  const details = {
    ...(reason === undefined ? {} : { reason }),
    ...slot,
  }
  return new ApiException(
    422,
    'PLAN_CANDIDATE_NOT_AVAILABLE',
    'This recipe cannot be chosen for these people and this meal',
    Object.keys(details).length === 0 ? undefined : details,
  )
}

export function planMealNotFound() {
  return new ApiException(404, 'PLAN_MEAL_NOT_FOUND', 'Meal not found')
}

export function shoppingMarkConflict(mark: ShoppingMarkDto | null) {
  return new ApiException(
    409,
    'SHOPPING_MARK_CONFLICT',
    'The shopping mark was changed by another request; reload the list and try again',
    { mark },
  )
}

export function shoppingItemNotFound() {
  return new ApiException(
    404,
    'SHOPPING_ITEM_NOT_FOUND',
    'Shopping item not found',
  )
}

export function shoppingItemConflict(item: ShoppingManualItemDto | null) {
  return new ApiException(
    409,
    'SHOPPING_ITEM_CONFLICT',
    'The shopping item was changed by another request; reload the list and try again',
    { item },
  )
}

export function shoppingItemLimitReached(limit: number) {
  return new ApiException(
    409,
    'SHOPPING_ITEM_LIMIT_REACHED',
    'The plan holds as many own shopping items as allowed',
    { limit },
  )
}
