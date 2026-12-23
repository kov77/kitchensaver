import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ShoppingManualItem } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'

import { AddManualItem } from './AddManualItem'
import { ManualItemRow } from './ManualItemRow'
import { styles } from './ShoppingList.styles'
import { sortManualItems } from './utils'

type ManualItemsSectionProps = {
  planId: string
  items: readonly ShoppingManualItem[]
}

export function ManualItemsSection({ planId, items }: ManualItemsSectionProps) {
  const { t } = useTranslation('plan')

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
      <AddManualItem
        planId={planId}
        trigger={(startAdding) => (
          <Button
            title={t('shopping-own-add')}
            variant="secondary"
            onPress={startAdding}
          />
        )}
      />
    </View>
  )
}
