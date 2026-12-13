import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuSlot } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { AllergenLines } from '@/components/organisms/AllergenLines'

import {
  CANDIDATE_WARNING_KEYS,
  MEAL_LABEL_KEYS,
  UNFILLED_REASON_LABEL_KEYS,
} from './constants'
import { styles } from './MenuSlotRow.styles'

type MenuSlotRowProps = {
  slot: MenuSlot
  recipe: MenuRecipe | undefined
}

export function MenuSlotRow({ slot, recipe }: MenuSlotRowProps) {
  const { t } = useTranslation('plan')
  const mealLabel = t(MEAL_LABEL_KEYS[slot.mealType])

  if (slot.status === 'UNFILLED') {
    return (
      <View style={styles.slot}>
        <Text variant="label" color="textMuted">
          {mealLabel}
        </Text>
        <Text variant="body" color="textMuted">
          {t(UNFILLED_REASON_LABEL_KEYS[slot.reason])}
        </Text>
      </View>
    )
  }

  const { portions, warnings } = slot

  return (
    <View style={styles.slot}>
      <Text variant="label" color="textMuted">
        {mealLabel}
      </Text>
      {recipe ? (
        <>
          <Text variant="button">{recipe.title}</Text>
          <Text variant="subtitle" color="textMuted">
            {t('candidate-meta', {
              cuisine: recipe.cuisine,
              minutes: recipe.totalMinutes,
            })}
          </Text>
        </>
      ) : null}
      <AllergenLines badges={portions.map(({ badge }) => badge)} />
      {warnings.map(({ code, personId }) => (
        <Text
          key={`${code}-${personId ?? ''}`}
          variant="subtitle"
          color="warning"
        >
          {t(CANDIDATE_WARNING_KEYS[code], {
            name: portions.find((portion) => portion.personId === personId)
              ?.name,
          })}
        </Text>
      ))}
    </View>
  )
}
