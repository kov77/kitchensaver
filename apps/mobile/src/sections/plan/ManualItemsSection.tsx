import { randomUUID } from 'expo-crypto'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useSaveShoppingItem } from '@/api/queries/useSaveShoppingItem'
import type { ShoppingManualItem } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { getErrorMessage, isShoppingItemConflictError } from '@/utils/errors'
import { useOpenValue } from '@/utils/useOpen'

import { ManualItemRow } from './ManualItemRow'
import { ManualItemSheet } from './ManualItemSheet'
import { styles } from './ShoppingList.styles'
import { sortManualItems } from './utils'

type ManualItemsSectionProps = {
  planId: string
  items: readonly ShoppingManualItem[]
}

export function ManualItemsSection({ planId, items }: ManualItemsSectionProps) {
  const { t } = useTranslation('plan')
  const [newItemId, { open: startAdding, close: stopAdding }] =
    useOpenValue<string>()
  const save = useSaveShoppingItem(planId)

  return (
    <View style={styles.section}>
      <Text variant="button" accessibilityRole="header">
        {t('shopping-own-title')}
      </Text>
      {items.length > 0 ? (
        <View style={styles.list}>
          {sortManualItems(items).map((item) => (
            <ManualItemRow key={item.id} planId={planId} item={item} />
          ))}
        </View>
      ) : null}
      <Button
        title={t('shopping-own-add')}
        variant="secondary"
        onPress={() => {
          save.reset()
          startAdding(randomUUID())
        }}
      />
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
                onSuccess: stopAdding,
                onError: (error) => {
                  if (isShoppingItemConflictError(error)) stopAdding()
                },
              },
            )
          }
          onClose={stopAdding}
        />
      ) : null}
    </View>
  )
}
