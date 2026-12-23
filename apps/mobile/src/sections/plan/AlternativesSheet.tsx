import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanCandidates } from '@/api/queries/usePlanCandidates'
import type { MenuSlot, PlanCandidate } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { getErrorMessage } from '@/utils/errors'
import { useOpenValue } from '@/utils/useOpen'

import { styles } from './AlternativesSheet.styles'
import { CandidateWarnings } from './CandidateWarnings'
import { MAX_EXCLUDED_CANDIDATES_PER_SLOT, MEAL_LABEL_KEYS } from './constants'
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
  const firstExcluded = currentCandidateId ? [currentCandidateId] : []
  const [excludedIds, setExcludedIds] =
    useState<readonly string[]>(firstExcluded)
  const { data, error, isFetching, isPlaceholderData, refetch } =
    usePlanCandidates(planId, slot, excludedIds)
  const [previewed, { open: openRecipe, close: closeRecipe }] =
    useOpenValue<PlanCandidate>()
  const options = data?.candidates.filter(
    ({ candidateId }) => candidateId !== currentCandidateId,
  )
  const hasPaged = excludedIds.length > firstExcluded.length
  const isChoosing = choosingId !== undefined

  const showOthers = () => {
    if (!options) return
    const seen = [
      ...excludedIds.slice(firstExcluded.length),
      ...options.map(({ candidateId }) => candidateId),
    ]
    setExcludedIds([
      ...firstExcluded,
      ...seen.slice(-(MAX_EXCLUDED_CANDIDATES_PER_SLOT - firstExcluded.length)),
    ])
  }

  return (
    <BottomSheet
      title={t('swap-title', { meal: t(MEAL_LABEL_KEYS[slot.mealType]) })}
      closeLabel={t('swap-close')}
      isBusy={isChoosing}
      onClose={onClose}
      footer={
        options && options.length > 0 ? (
          <Button
            title={t('replace-others')}
            variant="secondary"
            isLoading={isPlaceholderData && isFetching}
            isDisabled={isChoosing}
            onPress={showOthers}
          />
        ) : null
      }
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
      {options?.length === 0 && !hasPaged ? (
        <Text variant="body" color="textMuted">
          {t('swap-empty')}
        </Text>
      ) : null}
      {options?.length === 0 && hasPaged ? (
        <>
          <Text variant="body" color="textMuted">
            {t('swap-seen-all')}
          </Text>
          <Button
            title={t('swap-start-over')}
            variant="secondary"
            onPress={() => setExcludedIds(firstExcluded)}
          />
        </>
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
                <View style={styles.details}>
                  <CatalogImage images={recipe.images} size="dish" />
                  <View style={styles.optionText}>
                    <Text variant="button">{recipe.title}</Text>
                    <Text variant="subtitle" color="textMuted">
                      {meta}
                    </Text>
                    <CandidateWarnings
                      portions={portions}
                      warnings={warnings}
                    />
                  </View>
                </View>
                <View style={styles.actions}>
                  <View style={styles.action}>
                    <Button
                      title={t('recipe-view')}
                      accessibilityLabel={t('recipe-open-label', {
                        title: recipe.title,
                      })}
                      variant="secondary"
                      size="compact"
                      icon="recipe"
                      isDisabled={isChoosing}
                      onPress={() => openRecipe(candidate)}
                    />
                  </View>
                  <View style={styles.action}>
                    <Button
                      title={t('swap-choose')}
                      accessibilityLabel={t('swap-choose-label', {
                        title: recipe.title,
                      })}
                      size="compact"
                      isLoading={choosingId === candidateId}
                      isDisabled={isChoosing}
                      onPress={() => onChoose(candidate)}
                    />
                  </View>
                </View>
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
