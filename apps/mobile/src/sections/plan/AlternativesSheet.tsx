import { Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanCandidates } from '@/api/queries/usePlanCandidates'
import type { MenuSlot, PlanCandidate } from '@/api/types'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { TextLink } from '@/components/molecules/TextLink'
import { getErrorMessage } from '@/utils/errors'
import { useOpenValue } from '@/utils/useOpen'

import { styles } from './AlternativesSheet.styles'
import { CandidateWarnings } from './CandidateWarnings'
import { MEAL_LABEL_KEYS } from './constants'
import { RecipePreviewSheet } from './RecipePreviewSheet'

type AlternativesSheetProps = {
  planId: string
  slot: Pick<MenuSlot, 'mealDate' | 'mealType'>
  currentCandidateId: string | undefined
  choosingId?: string
  onChoose: (candidate: PlanCandidate) => void
  onClose: () => void
}

export function AlternativesSheet({
  planId,
  slot,
  currentCandidateId,
  choosingId,
  onChoose,
  onClose,
}: AlternativesSheetProps) {
  const { t } = useTranslation('plan')
  const { data, error, isFetching, refetch } = usePlanCandidates(planId, slot)
  const [previewed, { open: openRecipe, close: closeRecipe }] =
    useOpenValue<PlanCandidate>()
  const options = data?.candidates.filter(
    ({ candidateId }) => candidateId !== currentCandidateId,
  )

  return (
    <BottomSheet
      title={t('swap-title', { meal: t(MEAL_LABEL_KEYS[slot.mealType]) })}
      closeLabel={t('swap-close')}
      isBusy={choosingId !== undefined}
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
        <View style={styles.list}>
          {options.map((candidate) => {
            const { candidateId, recipe, portions, warnings } = candidate
            const meta = t('candidate-meta', {
              cuisine: recipe.cuisine,
              minutes: recipe.totalMinutes,
            })
            return (
              <View key={candidateId} style={styles.option}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: choosingId !== undefined,
                    busy: choosingId === candidateId,
                  }}
                  disabled={choosingId !== undefined}
                  onPress={() => onChoose(candidate)}
                  style={styles.choice}
                >
                  <CatalogImage images={recipe.images} size="dish" />
                  <View style={styles.optionText}>
                    <Text variant="button">{recipe.title}</Text>
                    <Text variant="subtitle" color="textMuted">
                      {meta}
                    </Text>
                  </View>
                  {choosingId === candidateId ? <Spinner /> : null}
                </Pressable>
                <TextLink
                  label={t('recipe-open')}
                  accessibilityLabel={t('recipe-open-label', {
                    title: recipe.title,
                  })}
                  onPress={() => openRecipe(candidate)}
                />
                <CandidateWarnings portions={portions} warnings={warnings} />
              </View>
            )
          })}
        </View>
      ) : null}
      {previewed ? (
        <RecipePreviewSheet
          recipeVersionId={previewed.recipe.recipeVersionId}
          title={previewed.recipe.title}
          portions={previewed.portions}
          onClose={closeRecipe}
        />
      ) : null}
    </BottomSheet>
  )
}
