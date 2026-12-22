import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'

import { PLAN_STEPS } from './constants'
import type { PlanStep } from './types'

type StepHeaderProps = {
  step: PlanStep
  title: string
  subtitle: string
  back: ComponentProps<typeof ScreenHeader>['back']
}

export function StepHeader({ step, title, subtitle, back }: StepHeaderProps) {
  const { t } = useTranslation('plan')

  return (
    <>
      <Text variant="label" color="textMuted">
        {t('step', {
          current: PLAN_STEPS.indexOf(step) + 1,
          total: PLAN_STEPS.length,
        })}
      </Text>
      <ScreenHeader title={title} subtitle={subtitle} back={back} />
    </>
  )
}
