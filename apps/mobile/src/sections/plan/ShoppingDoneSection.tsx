import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type {
  ShoppingListItem,
  ShoppingListMeal,
  ShoppingMarkState,
} from '@/api/types'
import { Icon } from '@/components/atoms/Icon'
import { Text } from '@/components/atoms/Text'
import { sizes } from '@/theme/sizes'
import { useOpen } from '@/utils/useOpen'

import { SHOPPING_DONE_TITLE_KEYS } from './constants'
import { styles } from './ShoppingList.styles'
import { ShoppingItemRow } from './ShoppingItemRow'

type ShoppingDoneSectionProps = {
  planId: string
  state: ShoppingMarkState
  items: readonly ShoppingListItem[]
  meals: readonly ShoppingListMeal[]
}

export function ShoppingDoneSection({
  planId,
  state,
  items,
  meals,
}: ShoppingDoneSectionProps) {
  const { t } = useTranslation('plan')
  const [isOpen, { toggle }] = useOpen()
  const title = t(SHOPPING_DONE_TITLE_KEYS[state], { count: items.length })

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: isOpen }}
        hitSlop={sizes.linkHitSlop}
        onPress={toggle}
        style={styles.sectionHeader}
      >
        <Text variant="button">{title}</Text>
        <Icon name={isOpen ? 'collapse' : 'expand'} />
      </Pressable>
      {isOpen ? (
        <View style={styles.list}>
          {items.map((item) => (
            <ShoppingItemRow
              key={`${item.foodKey}-${item.form}`}
              planId={planId}
              item={item}
              meals={meals}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}
