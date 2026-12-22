import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { ChoiceField } from '@/components/molecules/ChoiceField'
import { FormMessage } from '@/components/molecules/FormMessage'
import { TextField } from '@/components/molecules/TextField'
import { GOAL_TYPE_LABEL_KEYS } from '@/core/constants'
import type { EstimatedGoalType } from '@/core/types'
import { parseDecimal } from '@/utils/numbers'
import { toOptions } from '@/utils/options'

import { ESTIMATED_GOAL_TYPES } from './constants'
import { styles } from './EstimateReview.styles'
import { kcalFieldSchema } from './schemas'
import type { EstimateDraft } from './types'
import { formatSignedKcal, getAssumptionKey } from './utils'

type EstimateReviewProps = {
  estimate: EstimateDraft
  isUpdating: boolean
  errorMessage: string | null
  submitLabel: string
  isSaving: boolean
  onGoalTypeChange: (goalType: EstimatedGoalType) => void
  onTargetChange: (targetKcal: string) => void
  onSubmit: (dailyKcal: number) => void
}

export function EstimateReview({
  estimate: { maintenance, goalType, suggestion, targetKcal, isOwnTarget },
  isUpdating,
  errorMessage,
  submitLabel,
  isSaving,
  onGoalTypeChange,
  onTargetChange,
  onSubmit,
}: EstimateReviewProps) {
  const { t } = useTranslation(['goal', 'common'])
  const [targetError, setTargetError] = useState<string>()
  const { estimatedMaintenanceKcal, methodology, assumptions } = maintenance
  const hasNoSuggestion =
    goalType !== 'MAINTAIN' &&
    suggestion === null &&
    !isUpdating &&
    errorMessage === null

  const changeTarget = (text: string) => {
    setTargetError(undefined)
    onTargetChange(text)
  }

  const changeGoalType = (nextGoalType: EstimatedGoalType) => {
    setTargetError(undefined)
    onGoalTypeChange(nextGoalType)
  }

  const submit = () => {
    const result = kcalFieldSchema.safeParse({ dailyKcal: targetKcal })
    const kcal = parseDecimal(targetKcal)
    if (!result.success || kcal === null) {
      setTargetError(result.error?.issues[0]?.message)
      return
    }
    setTargetError(undefined)
    onSubmit(kcal)
  }

  return (
    <>
      <View style={styles.card}>
        <Text variant="label" accessibilityRole="header">
          {t('editor-estimate-title')}
        </Text>
        <Text variant="title">
          {`${estimatedMaintenanceKcal.toLocaleString('en-US')} ${t('editor-maintenance-suffix')}`}
        </Text>
        <Text variant="subtitle" color="textMuted">
          {t('editor-disclaimer')}
        </Text>
        <Text variant="label" color="textMuted">
          {t('editor-assumptions-label')}
        </Text>
        <Text variant="subtitle" color="textMuted">
          {methodology}
        </Text>
        {assumptions.map((assumption) => (
          <Text key={assumption} variant="subtitle" color="textMuted">
            {`• ${t(getAssumptionKey(assumption))}`}
          </Text>
        ))}
      </View>
      <ChoiceField
        label={t('editor-goal-type-label')}
        options={toOptions(ESTIMATED_GOAL_TYPES, (option) =>
          t(GOAL_TYPE_LABEL_KEYS[option]),
        )}
        value={goalType}
        isDisabled={isUpdating}
        onChange={changeGoalType}
      />
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      {hasNoSuggestion ? (
        <Text variant="subtitle" color="textMuted">
          {t('editor-no-suggestion')}
        </Text>
      ) : null}
      {suggestion && !isOwnTarget ? (
        <Text variant="subtitle" color="textMuted">
          {t('editor-pace-calculation', {
            maintenance: estimatedMaintenanceKcal.toLocaleString('en-US'),
            adjustment: formatSignedKcal(suggestion.adjustmentKcal),
            result: suggestion.suggestedKcal.toLocaleString('en-US'),
          })}
          {suggestion.isLimited ? ` ${t('editor-pace-limited')}` : ''}
        </Text>
      ) : null}
      {isOwnTarget ? (
        <Text variant="subtitle" color="textMuted">
          {t('editor-target-own')}
        </Text>
      ) : null}
      <TextField
        label={t('editor-target-label')}
        keyboardType="number-pad"
        value={targetKcal}
        errorMessage={targetError}
        editable={!isUpdating}
        accessory={isUpdating ? <Spinner /> : null}
        onChangeText={changeTarget}
      />
      <Button
        title={submitLabel}
        isLoading={isSaving}
        isDisabled={isUpdating}
        onPress={submit}
      />
    </>
  )
}
