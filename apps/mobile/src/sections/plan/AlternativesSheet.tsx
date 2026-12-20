import { Pressable, ScrollView } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanCandidates } from '@/api/queries/usePlanCandidates'
import type { MenuSlot, PlanCandidate } from '@/api/types'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { getErrorMessage } from '@/utils/errors'

import { styles } from './AlternativesSheet.styles'
import { MEAL_LABEL_KEYS } from './constants'

type AlternativesSheetProps = {
  planId: string
  slot: Pick<MenuSlot, 'mealDate' | 'mealType'>
  currentCandidateId: string | undefined
  onChoose: (candidate: PlanCandidate) => void
  onClose: () => void
}

export function AlternativesSheet({
  planId,
  slot,
  currentCandidateId,
  onChoose,
  onClose,
}: AlternativesSheetProps) {
  const { t } = useTranslation('plan')
  const { data, error, isFetching, refetch } = usePlanCandidates(planId, slot)
  const options = data?.candidates.filter(
    ({ candidateId }) => candidateId !== currentCandidateId,
  )

  return (
    <BottomSheet
      title={t('swap-title', { meal: t(MEAL_LABEL_KEYS[slot.mealType]) })}
      closeLabel={t('swap-close')}
      onClose={onClose}
    >
      {!data && error ? (
        <LoadFailure
          message={getErrorMessage(error)}
          retryLabel={t('retry')}
          isRetrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}
      {!data && !error ? <Spinner /> : null}
      {options?.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('swap-empty')}
        </Text>
      ) : null}
      {options && options.length > 0 ? (
        <ScrollView contentContainerStyle={styles.list}>
          {options.map((candidate) => {
            const { candidateId, recipe } = candidate
            const meta = t('candidate-meta', {
              cuisine: recipe.cuisine,
              minutes: recipe.totalMinutes,
            })
            return (
              <Pressable
                key={candidateId}
                accessibilityRole="button"
                accessibilityLabel={`${recipe.title}. ${meta}`}
                onPress={() => onChoose(candidate)}
                style={styles.option}
              >
                <Text variant="button">{recipe.title}</Text>
                <Text variant="subtitle" color="textMuted">
                  {meta}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}
    </BottomSheet>
  )
}
