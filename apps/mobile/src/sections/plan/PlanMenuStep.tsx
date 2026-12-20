import { useTranslation } from 'react-i18next'

import { usePlanMenus } from '@/api/queries/usePlanMenus'
import { useReloadPlan } from '@/api/queries/useReloadPlan'
import { useSavePlan } from '@/api/queries/useSavePlan'
import { useSelectMenu } from '@/api/queries/useSelectMenu'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { FormMessage } from '@/components/molecules/FormMessage'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import type { MenuRecipe } from '@/api/types'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'
import { useHardwareBack } from '@/utils/useHardwareBack'

import { MenuVariantCard } from './MenuVariantCard'
import type { DraftPlan, MenuChoice } from './types'
import {
  buildMenuSelection,
  countExcluded,
  getFilledSlots,
  hasStoredMealThatNoLongerFits,
  hasUnknownRecipe,
} from './utils'

type PlanMenuStepProps = {
  plan: DraftPlan
  choice: MenuChoice
  onChoiceChange: (choice: MenuChoice) => void
  onSaved: () => void
  onChangeSettings: () => void
  onPlanGone: () => void
  onClose: () => void
}

export function PlanMenuStep({
  plan: { id: planId },
  choice,
  onChoiceChange,
  onSaved,
  onChangeSettings,
  onPlanGone,
  onClose,
}: PlanMenuStepProps) {
  const { t } = useTranslation('plan')
  const { emphasis: selectedEmphasis, stored: storedMenu } = choice
  const menusQuery = usePlanMenus(planId)
  const selectMenu = useSelectMenu()
  const savePlan = useSavePlan()
  const reloadPlan = useReloadPlan()

  const isBusy =
    selectMenu.isPending || savePlan.isPending || reloadPlan.isPending
  const actionError = selectMenu.error ?? savePlan.error ?? reloadPlan.error
  const canReload = isRevisionConflictError(actionError)
  const recipesById = new Map<string, MenuRecipe>(
    (menusQuery.data?.recipes ?? []).map((recipe) => [
      recipe.recipeVersionId,
      recipe,
    ]),
  )
  const selectedVariant = menusQuery.data?.variants.find(
    ({ emphasis }) => emphasis === selectedEmphasis,
  )
  const hasBlockedMeal =
    selectedVariant !== undefined &&
    (hasStoredMealThatNoLongerFits(selectedVariant) ||
      hasUnknownRecipe(selectedVariant, recipesById))
  const canSave =
    selectedVariant !== undefined &&
    getFilledSlots(selectedVariant).length > 0 &&
    !hasBlockedMeal &&
    !canReload

  useHardwareBack(() => {
    if (!isBusy) onChangeSettings()
    return true
  })

  const save = () => {
    if (!selectedVariant || !menusQuery.data) return
    savePlan.reset()
    if (storedMenu?.emphasis === selectedVariant.emphasis) {
      savePlan.mutate(
        { planId, revision: storedMenu.revision },
        { onSuccess: onSaved },
      )
      return
    }
    selectMenu.mutate(
      {
        planId,
        body: {
          revision: menusQuery.data.revision,
          meals: buildMenuSelection(selectedVariant),
        },
      },
      {
        onSuccess: ({ revision: selectedRevision }) => {
          onChoiceChange({
            emphasis: selectedVariant.emphasis,
            stored: {
              emphasis: selectedVariant.emphasis,
              revision: selectedRevision,
            },
          })
          savePlan.mutate(
            { planId, revision: selectedRevision },
            { onSuccess: onSaved },
          )
        },
      },
    )
  }

  const reload = () => {
    reloadPlan.mutate(planId, {
      onSuccess: ({ status }) => {
        if (status === 'SAVED' || status === 'ACTIVE') {
          onSaved()
          return
        }
        if (status === 'ARCHIVED') {
          onPlanGone()
          return
        }
        onChoiceChange({ emphasis: null, stored: null })
        selectMenu.reset()
        savePlan.reset()
        void menusQuery.refetch()
      },
    })
  }

  return (
    <>
      <BackHeader
        label={t('change-settings')}
        isDisabled={isBusy}
        onBack={onChangeSettings}
      />
      <ScreenHeader
        title={t('options-title')}
        subtitle={t('options-subtitle')}
      />
      <QueryContent
        query={menusQuery}
        failureMessage={t('options-failure')}
        retryLabel={t('options-retry')}
      >
        {({ variants, pools }) => {
          if (variants.length === 0) {
            return (
              <>
                <Text variant="body">{t('options-empty')}</Text>
                {countExcluded(pools, 'TOO_SLOW') > 0 ? (
                  <Text variant="subtitle" color="textMuted">
                    {t('options-empty-slow')}
                  </Text>
                ) : null}
                <Text variant="subtitle" color="textMuted">
                  {t('options-empty-hint')}
                </Text>
              </>
            )
          }
          return (
            <>
              {variants.map((variant) => (
                <MenuVariantCard
                  key={variant.emphasis}
                  variant={variant}
                  recipes={recipesById}
                  isSelected={selectedEmphasis === variant.emphasis}
                  onPress={() => {
                    if (!isBusy && !storedMenu) {
                      onChoiceChange({
                        emphasis: variant.emphasis,
                        stored: null,
                      })
                    }
                  }}
                />
              ))}
              <Text variant="subtitle" color="textMuted">
                {t('options-note')}
              </Text>
            </>
          )
        }}
      </QueryContent>
      {hasBlockedMeal &&
      selectedVariant &&
      hasStoredMealThatNoLongerFits(selectedVariant) ? (
        <Text variant="body" color="warning">
          {t('menu-locked-blocked')}
        </Text>
      ) : null}
      {actionError ? (
        <FormMessage message={getErrorMessage(actionError)} />
      ) : null}
      {canReload ? (
        <Button
          title={t('reload-options')}
          variant="secondary"
          isLoading={reloadPlan.isPending}
          onPress={reload}
        />
      ) : null}
      <Button
        title={t('save-plan')}
        isDisabled={!canSave}
        isLoading={selectMenu.isPending || savePlan.isPending}
        onPress={save}
      />
      <Button
        title={t('close-menu')}
        variant="secondary"
        isDisabled={isBusy}
        onPress={onClose}
      />
    </>
  )
}
