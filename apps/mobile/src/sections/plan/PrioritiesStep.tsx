import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { Chip } from '@/components/atoms/Chip'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'

import {
  BUDGET_LABEL_KEYS,
  BUDGET_TIERS,
  PANTRY_LABEL_KEYS,
  PANTRY_MODES,
  PLAN_STEP,
  QUICK_LABEL_KEYS,
  QUICK_MINUTES,
} from './constants'
import { styles } from './PlanSteps.styles'
import { StepHeader } from './StepHeader'
import type { PlanModesDraft } from './types'

type PrioritiesStepProps = {
  participantCount: number
  initialModes: PlanModesDraft
  isGenerating: boolean
  errorMessage: string | null
  onGenerate: (modes: PlanModesDraft) => void
  onBack: (modes: PlanModesDraft) => void
}

type SingleChoiceProps<Value extends string | number> = {
  label: string
  options: readonly { value: Value; label: string }[]
  value: Value | null
  onChange: (value: Value | null) => void
}

function SingleChoice<Value extends string | number>({
  label,
  options,
  value,
  onChange,
}: SingleChoiceProps<Value>) {
  return (
    <View style={styles.group}>
      <Text variant="label" color="textMuted" accessibilityRole="header">
        {label}
      </Text>
      <View style={styles.options}>
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            role="radio"
            isSelected={value === option.value}
            onPress={() =>
              onChange(value === option.value ? null : option.value)
            }
          />
        ))}
      </View>
    </View>
  )
}

export function PrioritiesStep({
  participantCount,
  initialModes,
  isGenerating,
  errorMessage,
  onGenerate,
  onBack,
}: PrioritiesStepProps) {
  const { t } = useTranslation('plan')
  const [modes, setModes] = useState(initialModes)
  const change = (changes: Partial<PlanModesDraft>) =>
    setModes((previous) => ({ ...previous, ...changes }))
  const canFitMacros = participantCount > 0

  return (
    <>
      <StepHeader
        step={PLAN_STEP.PRIORITIES}
        title={t('priorities-title')}
        subtitle={t('priorities-subtitle')}
      />
      <SingleChoice
        label={t('quick-label')}
        options={QUICK_MINUTES.map((value) => ({
          value,
          label: t(QUICK_LABEL_KEYS[value]),
        }))}
        value={modes.maxCookingMinutes}
        onChange={(maxCookingMinutes) => change({ maxCookingMinutes })}
      />
      <SingleChoice
        label={t('budget-label')}
        options={BUDGET_TIERS.map((value) => ({
          value,
          label: t(BUDGET_LABEL_KEYS[value]),
        }))}
        value={modes.budgetTier}
        onChange={(budgetTier) => change({ budgetTier })}
      />
      <SingleChoice
        label={t('pantry-label')}
        options={PANTRY_MODES.map((value) => ({
          value,
          label: t(PANTRY_LABEL_KEYS[value]),
        }))}
        value={modes.pantryMode}
        onChange={(pantryMode) => change({ pantryMode })}
      />
      <View style={styles.options}>
        {canFitMacros ? (
          <Chip
            label={t('macro-fit')}
            isSelected={modes.macroFit}
            onPress={() => change({ macroFit: !modes.macroFit })}
          />
        ) : null}
        <Chip
          label={t('variety')}
          isSelected={modes.variety}
          onPress={() => change({ variety: !modes.variety })}
        />
        <Chip
          label={t('prep-ahead')}
          isSelected={modes.prepAhead}
          onPress={() => change({ prepAhead: !modes.prepAhead })}
        />
      </View>
      {canFitMacros ? null : (
        <Text variant="subtitle" color="textMuted">
          {t('macro-fit-needs-person')}
        </Text>
      )}
      {errorMessage ? <FormMessage message={errorMessage} /> : null}
      <Button
        title={t('generate-options')}
        isLoading={isGenerating}
        onPress={() => onGenerate(modes)}
      />
      <Button
        title={t('back')}
        variant="secondary"
        onPress={() => onBack(modes)}
      />
    </>
  )
}
