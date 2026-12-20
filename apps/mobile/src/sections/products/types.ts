export type DeclarationGroupName = 'contains' | 'mayContain'

import type { QueryStatus } from '@tanstack/react-query'

import type { ConfirmableFood } from '@/api/types'

export type ConfirmationValidity =
  'CHECKING' | 'UNKNOWN' | 'CURRENT' | 'EXPIRED' | 'STALE'

export type FoodCatalogState = {
  status: QueryStatus
  foods: readonly ConfirmableFood[] | undefined
}
