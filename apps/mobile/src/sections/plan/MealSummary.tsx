import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealType, MenuRecipe } from '@/api/types'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Icon } from '@/components/atoms/Icon'
import { Text } from '@/components/atoms/Text'
import { ActionMenu } from '@/components/molecules/ActionMenu'
import type { ActionMenuItem } from '@/components/molecules/types'
import { sizes } from '@/theme/sizes'

import { MEAL_LABEL_KEYS } from './constants'
import { styles } from './MealSummary.styles'
import { useRecipeMark } from './useRecipeMark'

type MealSummaryProps = {
  mealType: MealType
  recipe: MenuRecipe
  servingsNeeded: number
  accessibilityHint: string
  isKept?: boolean
  isChanged?: boolean
  details?: ReactNode
  actions: readonly ActionMenuItem[]
  onPress: () => void
}

export function MealSummary({
  mealType,
  recipe: { recipeId, title, cuisine, totalMinutes, kcalPerServing, images },
  servingsNeeded,
  accessibilityHint,
  isKept = false,
  isChanged = false,
  details,
  actions,
  onPress,
}: MealSummaryProps) {
  const { t } = useTranslation('plan')
  const recipeMark = useRecipeMark(recipeId)
  const mealLabel = t(MEAL_LABEL_KEYS[mealType])
  const meta = [
    t('candidate-meta', { cuisine, minutes: totalMinutes }),
    kcalPerServing === null
      ? null
      : t('kcal-per-serving', { kcal: Math.round(kcalPerServing) }),
    t('meal-servings', { count: servingsNeeded }),
  ]
    .filter(Boolean)
    .join(' · ')
  const states = [
    recipeMark.isFavorite ? t('meal-state-favorite') : null,
    recipeMark.isNotForMe ? t('meal-state-not-for-me') : null,
    isKept ? t('meal-state-kept') : null,
    isChanged ? t('meal-state-changed') : null,
  ].filter(Boolean)

  return (
    <View style={styles.container}>
      <View style={styles.summary}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            `${mealLabel}. ${title}. ${meta}`,
            ...states,
          ].join('. ')}
          accessibilityHint={accessibilityHint}
          onPress={onPress}
          style={styles.pressable}
        >
          <CatalogImage images={images} size="dish" />
          <View style={styles.text}>
            <View style={styles.labelRow}>
              <Text variant="label" color="textMuted">
                {mealLabel}
              </Text>
              {recipeMark.isFavorite ? (
                <Icon name="favoriteOn" size={sizes.badgeIcon} />
              ) : null}
              {recipeMark.isNotForMe ? (
                <Icon name="notForMeOn" size={sizes.badgeIcon} />
              ) : null}
              {isKept ? <Icon name="locked" size={sizes.badgeIcon} /> : null}
            </View>
            <Text variant="button">{title}</Text>
            <Text variant="subtitle" color="textMuted">
              {meta}
            </Text>
          </View>
        </Pressable>
        <ActionMenu
          accessibilityLabel={t('meal-actions', { title })}
          isBusy={recipeMark.isPending}
          items={[
            {
              key: 'favorite',
              label: recipeMark.isFavorite
                ? t('favorite-remove-action')
                : t('favorite-add-action'),
              icon: recipeMark.isFavorite ? 'favoriteOn' : 'favorite',
              isDisabled: !recipeMark.canToggleFavorite,
              onPress: () => recipeMark.toggle('FAVORITE'),
            },
            {
              key: 'not-for-me',
              label: recipeMark.isNotForMe
                ? t('not-for-me-remove-action')
                : t('not-for-me-add-action'),
              icon: recipeMark.isNotForMe ? 'notForMeOn' : 'notForMe',
              isDisabled: !recipeMark.canToggleNotForMe,
              onPress: () => recipeMark.toggle('NOT_FOR_ME'),
            },
            ...actions,
          ]}
        />
      </View>
      {details ? <View style={styles.details}>{details}</View> : null}
    </View>
  )
}
