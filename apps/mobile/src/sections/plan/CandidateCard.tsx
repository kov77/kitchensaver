import { Pressable } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { PlanCandidate } from '@/api/types'
import { Text } from '@/components/atoms/Text'

import { styles } from './CandidateCard.styles'
import { CANDIDATE_WARNING_KEYS } from './constants'
import { collectAllergens, describeAllergens } from './utils'

type CandidateCardProps = {
  candidate: PlanCandidate
  isSelected: boolean
  onPress: () => void
}

export function CandidateCard({
  candidate,
  isSelected,
  onPress,
}: CandidateCardProps) {
  const { t } = useTranslation('plan')
  const { recipe, servingsNeeded, portions, warnings } = candidate
  const allergens = collectAllergens(candidate)
  const meta = t('candidate-meta', {
    cuisine: recipe.cuisine,
    minutes: recipe.totalMinutes,
  })

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${recipe.title}. ${meta}`}
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.card, isSelected && styles.selected]}
    >
      <Text variant="button">{recipe.title}</Text>
      <Text variant="subtitle" color="textMuted">
        {meta}
      </Text>
      <Text variant="subtitle" color="textMuted">
        {t('candidate-servings', { count: servingsNeeded })}
      </Text>
      {portions.map(({ personId, name, factor, kcal, targetKcal }) => (
        <Text key={personId} variant="body">
          {t('portion-line', { name, factor, kcal, target: targetKcal })}
        </Text>
      ))}
      {allergens.contains.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-contains', {
            list: describeAllergens(allergens.contains),
          })}
        </Text>
      ) : null}
      {allergens.mayContain.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-may-contain', {
            list: describeAllergens(allergens.mayContain),
          })}
        </Text>
      ) : null}
      {allergens.possible.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-possible', {
            list: describeAllergens(allergens.possible),
          })}
        </Text>
      ) : null}
      {allergens.hasUnverified ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-unverified')}
        </Text>
      ) : null}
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
    </Pressable>
  )
}
