import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useDeleteShoppingItem } from '@/api/queries/useDeleteShoppingItem'
import { useSaveShoppingItem } from '@/api/queries/useSaveShoppingItem'
import type { ShoppingManualItem } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { getErrorMessage } from '@/utils/errors'
import { useOpen } from '@/utils/useOpen'

import { ManualItemSheet } from './ManualItemSheet'
import { styles } from './ShoppingList.styles'

type ManualItemRowProps = {
  planId: string
  item: ShoppingManualItem
}

export function ManualItemRow({ planId, item }: ManualItemRowProps) {
  const { t } = useTranslation('plan')
  const { id: itemId, name, quantity, collected, revision } = item
  const [isEditing, { open: startEditing, close: stopEditing }] = useOpen()
  const [isAsking, { open: ask, close: cancel }] = useOpen()
  const save = useSaveShoppingItem(planId)
  const remove = useDeleteShoppingItem(planId)
  const isBusy = save.isPending || remove.isPending

  const saveItem = (
    changes: Partial<
      Pick<ShoppingManualItem, 'name' | 'quantity' | 'collected'>
    >,
    onDone?: () => void,
  ) =>
    save.mutate(
      { itemId, body: { name, quantity, collected, revision, ...changes } },
      { onSuccess: onDone },
    )

  return (
    <View style={styles.item}>
      <View style={styles.itemRow}>
        <IconButton
          icon={collected ? 'checked' : 'unchecked'}
          accessibilityLabel={
            collected
              ? t('shopping-unmark-item', { name })
              : t('shopping-mark-item', { name })
          }
          isLoading={save.isPending && !isEditing}
          isDisabled={isBusy}
          onPress={() => saveItem({ collected: !collected })}
        />
        <View style={styles.itemMain}>
          <Text variant="button">{name}</Text>
          {quantity ? <Text variant="body">{quantity}</Text> : null}
        </View>
        <IconButton
          icon="edit"
          accessibilityLabel={t('shopping-own-edit-label', { name })}
          isDisabled={isBusy}
          onPress={() => {
            save.reset()
            startEditing()
          }}
        />
        <IconButton
          icon="delete"
          variant="danger"
          accessibilityLabel={t('shopping-own-delete-label', { name })}
          isDisabled={isBusy}
          onPress={ask}
        />
      </View>
      {isEditing ? (
        <ManualItemSheet
          title={t('shopping-own-edit-title')}
          initialValues={{ name, quantity: quantity ?? '' }}
          isSaving={save.isPending}
          errorMessage={save.error ? getErrorMessage(save.error) : null}
          onSubmit={(changes) => saveItem(changes, stopEditing)}
          onClose={stopEditing}
        />
      ) : null}
      {isAsking ? (
        <ConfirmDialog
          title={t('shopping-own-delete-title', { name })}
          message={t('shopping-own-delete-message')}
          confirmLabel={t('shopping-own-delete-confirm')}
          cancelLabel={t('delete-cancel')}
          confirmVariant="danger"
          isConfirming={remove.isPending}
          onConfirm={() =>
            remove.mutate({ itemId, revision }, { onSettled: cancel })
          }
          onCancel={cancel}
        />
      ) : null}
    </View>
  )
}
