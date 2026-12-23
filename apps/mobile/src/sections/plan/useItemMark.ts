import { useClearShoppingMark } from '@/api/queries/useClearShoppingMark'
import { useSetShoppingMark } from '@/api/queries/useSetShoppingMark'
import type { ShoppingListItem, ShoppingMarkState } from '@/api/types'

import { toHaveMarkBody, toMarkBody } from './utils'

export function useItemMark(planId: string, item: ShoppingListItem) {
  const setMark = useSetShoppingMark(planId)
  const clearMark = useClearShoppingMark(planId)
  const { foodKey, form, mark } = item

  const markAs = (state: ShoppingMarkState, onDone?: () => void) =>
    setMark.mutate(
      { foodKey, form, body: toMarkBody(item, state) },
      { onSuccess: onDone },
    )

  const markHave = (haveG: number, onDone?: () => void) =>
    setMark.mutate(
      { foodKey, form, body: toHaveMarkBody(item, haveG) },
      { onSuccess: onDone },
    )

  const putBack = (onDone?: () => void) => {
    if (!mark) return
    clearMark.mutate(
      { foodKey, form, revision: mark.revision },
      { onSuccess: onDone },
    )
  }

  return {
    isBusy: setMark.isPending || clearMark.isPending,
    error: setMark.error ?? clearMark.error,
    pendingState: setMark.isPending ? setMark.variables.body.state : null,
    isPuttingBack: clearMark.isPending,
    markAs,
    markHave,
    putBack,
  }
}
