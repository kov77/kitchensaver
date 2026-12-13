import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePlanMenus } from '@/api/queries/usePlanMenus'
import { useReloadPlan } from '@/api/queries/useReloadPlan'
import { useSavePlan } from '@/api/queries/useSavePlan'
import { useSelectMenu } from '@/api/queries/useSelectMenu'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import type { MenuRecipe, MenuVariant } from '@/api/types'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'

import { MenuVariantCard } from './MenuVariantCard'
import type { DraftPlan } from './types'
import {
  buildMenuSelection,
  countExcluded,
  getFilledSlots,
  hasStoredMealThatNoLongerFits,
  hasUnknownRecipe,
} from './utils'

type StoredMenu = {
  emphasis: MenuVariant['emphasis']
  revision: number
}

type PlanMenuStepProps = {
  plan: DraftPlan
  isLeaving: boolean
  leaveError: unknown
  onSaved: () => void
  onActionStart: () => void
  onChangeSettings: () => void
}

export function PlanMenuStep({
  plan,
  isLeaving,
  leaveError,
  onSaved,
  onActionStart,
  onChangeSettings,
}: PlanMenuStepProps) {
  const { t } = useTranslation('plan')
  const { id: planId } = plan
  const [selectedEmphasis, setSelectedEmphasis] = useState<
    MenuVariant['emphasis'] | null
  >(null)
  const [storedMenu, setStoredMenu] = useState<StoredMenu | null>(null)
  const menusQuery = usePlanMenus(planId)
  const selectMenu = useSelectMenu()
  const savePlan = useSavePlan()
  const reloadPlan = useReloadPlan()

  const isBusy =
    selectMenu.isPending ||
    savePlan.isPending ||
    reloadPlan.isPending ||
    isLeaving
  const actionError =
    selectMenu.error ?? savePlan.error ?? reloadPlan.error ?? leaveError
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

  const save = () => {
    if (!selectedVariant || !menusQuery.data) return
    onActionStart()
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
          setStoredMenu({
            emphasis: selectedVariant.emphasis,
            revision: selectedRevision,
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
    onActionStart()
    reloadPlan.mutate(planId, {
      onSuccess: ({ status }) => {
        if (status === 'SAVED' || status === 'ACTIVE') {
          onSaved()
          return
        }
        if (status === 'ARCHIVED') {
          onChangeSettings()
          return
        }
        setSelectedEmphasis(null)
        setStoredMenu(null)
        selectMenu.reset()
        savePlan.reset()
        void menusQuery.refetch()
      },
    })
  }

  return (
    <>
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
                      setSelectedEmphasis(variant.emphasis)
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
        title={t('change-settings')}
        variant="secondary"
        isDisabled={isBusy && !isLeaving}
        isLoading={isLeaving}
        onPress={onChangeSettings}
      />
    </>
  )
}
