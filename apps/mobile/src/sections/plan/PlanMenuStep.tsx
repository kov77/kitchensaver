import { useTranslation } from 'react-i18next'

import { usePlanMenus } from '@/api/queries/usePlanMenus'
import { useReloadPlan } from '@/api/queries/useReloadPlan'
import { useSavePlan } from '@/api/queries/useSavePlan'
import { useSelectMenu } from '@/api/queries/useSelectMenu'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { ChipCarousel } from '@/components/molecules/ChipCarousel'
import { FormMessage } from '@/components/molecules/FormMessage'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import type { MenuRecipe, MenuSlot } from '@/api/types'
import { SCENARIO } from '@/core/constants'
import { startScenario } from '@/core/scenarioTimings'
import { useScenarioReady } from '@/core/useScenarioReady'
import {
  getErrorMessage,
  isPlanNotFoundError,
  isRevisionConflictError,
} from '@/utils/errors'
import { useHardwareBack } from '@/utils/useHardwareBack'
import { useOpenValue } from '@/utils/useOpen'

import { AlternativesSheet } from './AlternativesSheet'
import {
  EMPTY_MENU_CHOICE,
  MEAL_LABEL_KEYS,
  VARIANT_EMPHASIS_LABEL_KEYS,
} from './constants'
import { DayCalories } from './DayCalories'
import { DayStrip } from './DayStrip'
import { MealGaps } from './MealGaps'
import { MenuMealCard } from './MenuMealCard'
import type { DraftPlan, MenuChoice } from './types'
import {
  applySwaps,
  buildMenuSelection,
  countExcluded,
  findSmallPools,
  findUnavailableSlots,
  getFilledSlots,
  groupSlotsByDay,
  hasEmptyMeal,
  hasStoredMealThatNoLongerFits,
  hasUnknownRecipe,
  isSelectionStored,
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
  plan: { id: planId, participants },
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
  useScenarioReady(menusQuery.data !== undefined, [SCENARIO.MENU_GENERATE])
  const selectMenu = useSelectMenu()
  const savePlan = useSavePlan()
  const reloadPlan = useReloadPlan()
  const [swapSlot, { open: openSwap, close: closeSwap }] =
    useOpenValue<MenuSlot>()

  const isBusy =
    selectMenu.isPending || savePlan.isPending || reloadPlan.isPending
  const actionError = reloadPlan.isPending
    ? null
    : (selectMenu.error ?? savePlan.error ?? reloadPlan.error)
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
    startScenario(SCENARIO.MENU_SAVE)
    const meals = buildMenuSelection(selectedVariant)
    const selectionKey = JSON.stringify(meals)
    const storeChoice = (revision: number) =>
      onChoiceChange({
        ...choice,
        emphasis: selectedVariant.emphasis,
        stored: { revision, selectionKey },
      })
    let hasRecovered = false
    const recover = (error: Error) => {
      if (hasRecovered || !isRevisionConflictError(error)) return
      hasRecovered = true
      reloadPlan.mutate(planId, {
        onSuccess: ({ status, revision, meals: storedMeals }) => {
          if (status === 'SAVED' || status === 'ACTIVE') {
            onSaved()
            return
          }
          if (!isSelectionStored(storedMeals, meals)) return
          selectMenu.reset()
          savePlan.reset()
          storeChoice(revision)
          markSaved(revision)
        },
        onError: (reloadError) => {
          if (isPlanNotFoundError(reloadError)) onPlanGone()
        },
      })
    }
    const markSaved = (revision: number) =>
      savePlan.mutate(
        { planId, revision },
        { onSuccess: onSaved, onError: recover },
      )
    if (storedMenu?.selectionKey === selectionKey) {
      markSaved(storedMenu.revision)
      return
    }
    selectMenu.mutate(
      {
        planId,
        body: {
          revision: storedMenu?.revision ?? menusQuery.data.revision,
          meals,
        },
      },
      {
        onSuccess: ({ revision: selectedRevision }) => {
          storeChoice(selectedRevision)
          markSaved(selectedRevision)
        },
        onError: recover,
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
        onChoiceChange(EMPTY_MENU_CHOICE)
        selectMenu.reset()
        savePlan.reset()
        void menusQuery.refetch()
      },
      onError: (error) => {
        if (isPlanNotFoundError(error)) onPlanGone()
      },
    })
  }

  return (
    <>
      <ScreenHeader
        title={t('options-title')}
        info={t('options-info')}
        back={{
          label: t('change-settings'),
          onPress: onChangeSettings,
          isDisabled: isBusy,
        }}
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
              <ChipCarousel
                options={variants.map(({ emphasis }) => ({
                  value: emphasis,
                  label: t(VARIANT_EMPHASIS_LABEL_KEYS[emphasis]),
                }))}
                value={shown.emphasis}
                previousLabel={t('menus-previous')}
                nextLabel={t('menus-next')}
                onChange={(emphasis) => {
                  if (!isBusy && !storedMenu && emphasis !== shown.emphasis) {
                    onChoiceChange({ ...choice, emphasis, swaps: {} })
                  }
                }}
              />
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
              {findSmallPools(pools, shown).map(
                ({ mealType, eligibleCount }) => (
                  <Text key={mealType} variant="subtitle" color="warning">
                    {t('menu-small-pool', {
                      meal: t(MEAL_LABEL_KEYS[mealType]),
                      count: eligibleCount,
                    })}
                  </Text>
                ),
              )}
              <MealGaps
                gaps={findUnavailableSlots(shown, recipesById)}
                onSelectDay={(mealDate) =>
                  onChoiceChange({ ...choice, day: mealDate })
                }
              />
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
                  <DayCalories
                    participants={participants}
                    portions={day.slots.flatMap((slot) =>
                      slot.status === 'FILLED' ? slot.portions : [],
                    )}
                  />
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
        isLoading={
          selectMenu.isPending || savePlan.isPending || reloadPlan.isPending
        }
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
