import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanMenus } from '@/api/queries/usePlanMenus'
import { useReloadPlan } from '@/api/queries/useReloadPlan'
import { useSavePlan } from '@/api/queries/useSavePlan'
import { useSelectMenu } from '@/api/queries/useSelectMenu'
import { Button } from '@/components/atoms/Button'
import { Chip } from '@/components/atoms/Chip'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { FormMessage } from '@/components/molecules/FormMessage'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import type { MenuRecipe, MenuSlot } from '@/api/types'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'
import { useHardwareBack } from '@/utils/useHardwareBack'
import { useOpenValue } from '@/utils/useOpen'

import { AlternativesSheet } from './AlternativesSheet'
import { EMPTY_MENU_CHOICE, VARIANT_EMPHASIS_LABEL_KEYS } from './constants'
import { DayStrip } from './DayStrip'
import { MenuMealCard } from './MenuMealCard'
import { styles } from './PlanSteps.styles'
import type { DraftPlan, MenuChoice } from './types'
import {
  applySwaps,
  buildMenuSelection,
  countExcluded,
  getFilledSlots,
  groupSlotsByDay,
  hasEmptyMeal,
  hasStoredMealThatNoLongerFits,
  hasUnknownRecipe,
  toSlotKey,
  toSwap,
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
  const {
    emphasis: selectedEmphasis,
    stored: storedMenu,
    day: selectedDay,
    swaps,
  } = choice
  const menusQuery = usePlanMenus(planId)
  const selectMenu = useSelectMenu()
  const savePlan = useSavePlan()
  const reloadPlan = useReloadPlan()
  const [swapSlot, { open: openSwap, close: closeSwap }] =
    useOpenValue<MenuSlot>()

  const isBusy =
    selectMenu.isPending || savePlan.isPending || reloadPlan.isPending
  const actionError = selectMenu.error ?? savePlan.error ?? reloadPlan.error
  const canReload = isRevisionConflictError(actionError)
  const recipesById = new Map<string, MenuRecipe>(
    [
      ...(menusQuery.data?.recipes ?? []),
      ...Object.values(swaps).map(({ recipe }) => recipe),
    ].map((recipe) => [recipe.recipeVersionId, recipe]),
  )
  const variants = menusQuery.data?.variants ?? []
  const baseVariant =
    variants.find(({ emphasis }) => emphasis === selectedEmphasis) ??
    variants[0]
  const selectedVariant = baseVariant
    ? applySwaps(baseVariant, swaps)
    : undefined
  const swapKey = JSON.stringify(
    Object.entries(swaps).map(([key, { slot }]) => [key, slot.candidateId]),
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
    if (
      storedMenu?.emphasis === selectedVariant.emphasis &&
      storedMenu.swapKey === swapKey
    ) {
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
          revision: storedMenu?.revision ?? menusQuery.data.revision,
          meals: buildMenuSelection(selectedVariant),
        },
      },
      {
        onSuccess: ({ revision: selectedRevision }) => {
          onChoiceChange({
            ...choice,
            emphasis: selectedVariant.emphasis,
            stored: {
              emphasis: selectedVariant.emphasis,
              revision: selectedRevision,
              swapKey,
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
        onChoiceChange(EMPTY_MENU_CHOICE)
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
          const shown = selectedVariant ?? variants[0]
          if (!shown) return null
          const days = groupSlotsByDay(shown)
          const day =
            days.find(({ mealDate }) => mealDate === selectedDay) ?? days[0]
          return (
            <>
              <View style={styles.options}>
                {variants.map(({ emphasis }) => (
                  <Chip
                    key={emphasis}
                    label={t(VARIANT_EMPHASIS_LABEL_KEYS[emphasis])}
                    role="radio"
                    isSelected={emphasis === shown.emphasis}
                    onPress={() => {
                      if (!isBusy && !storedMenu) {
                        onChoiceChange({ ...choice, emphasis, swaps: {} })
                      }
                    }}
                  />
                ))}
              </View>
              <Text variant="subtitle" color="textMuted">
                {t('menu-summary', {
                  filled: getFilledSlots(shown).length,
                  total: shown.slots.length,
                })}
              </Text>
              {shown.warnings.map(
                ({ code, recipeId, slots: repeatedSlots }) => (
                  <Text
                    key={`${code}-${recipeId}`}
                    variant="subtitle"
                    color="warning"
                  >
                    {t('menu-warning-REPEATED_RECIPE', {
                      recipe: recipesById.get(recipeId)?.title ?? '',
                      count: repeatedSlots.length,
                    })}
                  </Text>
                ),
              )}
              {hasEmptyMeal(shown) ? (
                <Text variant="subtitle" color="warning">
                  {t('menu-unfilled-note')}
                </Text>
              ) : null}
              {day ? (
                <>
                  <DayStrip
                    days={days.map(({ mealDate }) => mealDate)}
                    selectedDay={day.mealDate}
                    onSelect={(mealDate) =>
                      onChoiceChange({ ...choice, day: mealDate })
                    }
                  />
                  {day.slots.map((slot) => (
                    <MenuMealCard
                      key={toSlotKey(slot)}
                      slot={slot}
                      recipe={
                        slot.status === 'FILLED'
                          ? recipesById.get(slot.candidateId)
                          : undefined
                      }
                      onSwap={() => {
                        if (!isBusy) openSwap(slot)
                      }}
                    />
                  ))}
                </>
              ) : null}
              <Text variant="subtitle" color="textMuted">
                {t('options-note')}
              </Text>
            </>
          )
        }}
      </QueryContent>
      {swapSlot ? (
        <AlternativesSheet
          planId={planId}
          slot={swapSlot}
          currentCandidateId={
            swapSlot.status === 'FILLED' ? swapSlot.candidateId : undefined
          }
          onChoose={(candidate) => {
            onChoiceChange({
              ...choice,
              emphasis: selectedVariant?.emphasis ?? selectedEmphasis,
              swaps: {
                ...swaps,
                [toSlotKey(swapSlot)]: toSwap(swapSlot, candidate),
              },
            })
            closeSwap()
          }}
          onClose={closeSwap}
        />
      ) : null}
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
