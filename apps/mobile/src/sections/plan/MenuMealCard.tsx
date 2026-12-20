import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MenuRecipe, MenuSlot } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { AllergenLines } from '@/components/organisms/AllergenLines'
import { useOpen } from '@/utils/useOpen'

import {
  CANDIDATE_WARNING_KEYS,
  MEAL_LABEL_KEYS,
  UNFILLED_REASON_LABEL_KEYS,
} from './constants'
import { FavoriteButton } from './FavoriteButton'
import { styles } from './MenuMealCard.styles'

type MenuMealCardProps = {
  slot: MenuSlot
  recipe: MenuRecipe | undefined
  onSwap: () => void
}

export function MenuMealCard({ slot, recipe, onSwap }: MenuMealCardProps) {
  const { t } = useTranslation('plan')
  const [isOpen, { toggle }] = useOpen()
  const mealLabel = t(MEAL_LABEL_KEYS[slot.mealType])

  if (slot.status === 'UNFILLED') {
    return (
      <View style={styles.card}>
        <Text variant="label" color="textMuted">
          {mealLabel}
        </Text>
        <Text variant="body" color="textMuted">
          {t(UNFILLED_REASON_LABEL_KEYS[slot.reason])}
        </Text>
        <IconButton
          icon="swap"
          accessibilityLabel={t('swap-label', { meal: mealLabel })}
          onPress={onSwap}
        />
      </View>
    )
  }

  const { portions, warnings } = slot
  const title = recipe?.title ?? ''
  const meta = recipe
    ? [
        t('candidate-meta', {
          cuisine: recipe.cuisine,
          minutes: recipe.totalMinutes,
        }),
        recipe.kcalPerServing === null
          ? null
          : t('kcal-per-serving', { kcal: Math.round(recipe.kcalPerServing) }),
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${mealLabel}. ${title}. ${meta}`}
        accessibilityHint={t('menu-meal-hint')}
        accessibilityState={{ expanded: isOpen }}
        onPress={toggle}
      >
        <View style={styles.image} />
      </Pressable>
      <View style={styles.header}>
        <View style={styles.title}>
          <Text variant="label" color="textMuted">
            {mealLabel}
          </Text>
          <Text variant="button">{title}</Text>
          <Text variant="subtitle" color="textMuted">
            {meta}
          </Text>
        </View>
        {recipe ? (
          <FavoriteButton recipeId={recipe.recipeId} title={title} />
        ) : null}
        <IconButton
          icon="swap"
          accessibilityLabel={t('swap-label', { meal: mealLabel })}
          onPress={onSwap}
        />
      </View>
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
      {isOpen ? (
        <View style={styles.details}>
          {portions.map(({ personId, name, factor, kcal }) => (
            <Text key={personId} variant="subtitle">
              {t('menu-portion', {
                name,
                factor,
                kcal: Math.round(kcal),
              })}
            </Text>
          ))}
          {slot.servingsNeeded > portions.length ? (
            <Text variant="subtitle" color="textMuted">
              {t('menu-extra-servings', {
                count: slot.servingsNeeded - portions.length,
              })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
