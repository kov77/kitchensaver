import { randomUUID } from 'expo-crypto'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useSaveShoppingItem } from '@/api/queries/useSaveShoppingItem'
import { getErrorMessage, isShoppingItemConflictError } from '@/utils/errors'
import { useOpenValue } from '@/utils/useOpen'

import { ManualItemSheet } from './ManualItemSheet'

type AddManualItemProps = {
  planId: string
  trigger: (startAdding: () => void) => ReactNode
}

export function AddManualItem({ planId, trigger }: AddManualItemProps) {
  const { t } = useTranslation('plan')
  const [newItemId, { open, close }] = useOpenValue<string>()
  const save = useSaveShoppingItem(planId)

  const startAdding = () => {
    save.reset()
    open(randomUUID())
  }

  return (
    <>
      {trigger(startAdding)}
      {newItemId ? (
        <ManualItemSheet
          title={t('shopping-own-add')}
          initialValues={{ name: '', quantity: '' }}
          isSaving={save.isPending}
          errorMessage={
            save.error && !isShoppingItemConflictError(save.error)
              ? getErrorMessage(save.error)
              : null
          }
          onSubmit={({ name, quantity }) =>
            save.mutate(
              {
                itemId: newItemId,
                body: { name, quantity, collected: false, revision: null },
              },
              {
                onSuccess: close,
                onError: (error) => {
                  if (isShoppingItemConflictError(error)) close()
                },
              },
            )
          }
          onClose={close}
        />
      ) : null}
    </>
  )
}
