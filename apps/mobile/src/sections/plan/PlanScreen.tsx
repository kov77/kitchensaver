import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlan } from '@/api/queries/usePlan'
import { useSelectCandidate } from '@/api/queries/useSelectCandidate'
import type { PlanMeal } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { IconButton } from '@/components/atoms/IconButton'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { SCENARIO } from '@/core/constants'
import { startScenario } from '@/core/scenarioTimings'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'
import { useScenarioReady } from '@/core/useScenarioReady'
import { formatDisplayDay, parseIsoDate, toIsoDate } from '@/utils/dates'
import { toggleInSet } from '@/utils/sets'
import { useOpenValue } from '@/utils/useOpen'
import { usePrefetchImages } from '@/utils/usePrefetchImages'

import { AlternativesSheet } from './AlternativesSheet'
import { CHANGED_MEAL_HIGHLIGHT_MS } from './constants'
import { DayCalories } from './DayCalories'
import { DayStrip } from './DayStrip'
import { EmptyMealCard } from './EmptyMealCard'
import { MealGaps } from './MealGaps'
import { MealSummary } from './MealSummary'
import { styles } from './PlanScreen.styles'
import { ReplacementsSheet } from './ReplacementsSheet'
import type { Replacement } from './types'
import {
  findMealGaps,
  getPlanTitle,
  listPlanDays,
  listSlots,
  toSlotKey,
} from './utils'

type SlotRef = Pick<PlanMeal, 'mealDate' | 'mealType'>

type SwapTarget = SlotRef & {
  currentCandidateId?: string
}

export function PlanScreen() {
  const { t } = useTranslation('plan')
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const router = useRouter()
  const planQuery = usePlan(planId)
  useRefetchOnForeground(planQuery.refetch)
  useScenarioReady(planQuery.data !== undefined, [
    SCENARIO.PLAN_OPEN,
    SCENARIO.MENU_SAVE,
  ])
  usePrefetchImages(
    (planQuery.data?.meals ?? []).flatMap(({ recipe: { images } }) =>
      images.slice(0, 1).map(({ url }) => url),
    ),
  )
  const { goBack } = useLeaveScreen('/')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [swapTarget, { open: openSwap, close: closeSwap }] =
    useOpenValue<SwapTarget>()
  const {
    mutate: selectCandidate,
    isPending: isSwapping,
    variables: swapRequest,
  } = useSelectCandidate()
  const [pinnedKeys, setPinnedKeys] = useState<ReadonlySet<string>>(new Set())
  const [highlightedKeys, setHighlightedKeys] = useState<ReadonlySet<string>>(
    new Set(),
  )
  useEffect(() => {
    if (highlightedKeys.size === 0) return
    const timer = setTimeout(
      () => setHighlightedKeys(new Set()),
      CHANGED_MEAL_HIGHLIGHT_MS,
    )
    return () => clearTimeout(timer)
  }, [highlightedKeys])
  const highlight = (slots: readonly SlotRef[]) =>
    setHighlightedKeys(new Set(slots.map(toSlotKey)))
  const [replacement, { open: openReplacement, close: closeReplacement }] =
    useOpenValue<Replacement>()
  const startReplacement = (value: Replacement) => {
    startScenario(SCENARIO.PLAN_REPLACE)
    openReplacement(value)
  }
  const { data: loadedPlan } = planQuery
  const planDays = loadedPlan
    ? listPlanDays(loadedPlan.periodStart, loadedPlan.days)
    : []
  const today = toIsoDate(new Date())
  const day =
    planDays.find((planDay) => planDay === selectedDay) ??
    planDays.find((planDay) => planDay === today) ??
    planDays[0]
  const isUnpinned = (slot: SlotRef) => !pinnedKeys.has(toSlotKey(slot))
  const mealTypes = loadedPlan?.mealTypes ?? []
  const dayTargets = day ? listSlots([day], mealTypes).filter(isUnpinned) : []
  const planTargets = listSlots(planDays, mealTypes).filter(isUnpinned)
  const replaceDayTitle = day
    ? t('replace-day', { day: formatDisplayDay(parseIsoDate(day)) })
    : ''

  return (
    <AppScreen>
      <ScreenHeader
        title={loadedPlan ? getPlanTitle(loadedPlan) : undefined}
        back={{ label: t('back'), onPress: goBack }}
        actions={
          loadedPlan ? (
            <>
              <IconButton
                icon="refresh"
                accessibilityLabel={replaceDayTitle}
                isDisabled={dayTargets.length === 0}
                onPress={() =>
                  startReplacement({
                    title: replaceDayTitle,
                    targets: dayTargets,
                  })
                }
              />
              <IconButton
                icon="shuffle"
                accessibilityLabel={t('replace-week')}
                isDisabled={planTargets.length === 0}
                onPress={() =>
                  startReplacement({
                    title: t('replace-week'),
                    targets: planTargets,
                  })
                }
              />
            </>
          ) : null
        }
      />
      <QueryContent
        query={planQuery}
        failureMessage={t('detail-failure')}
        retryLabel={t('retry')}
      >
        {({ meals, participants }) => {
          if (!day) return null
          const mealsByKey = new Map(
            meals.map((meal) => [toSlotKey(meal), meal]),
          )
          return (
            <>
              <MealGaps
                gaps={findMealGaps(planDays, mealTypes, meals)}
                onSelectDay={setSelectedDay}
              />
              <DayStrip
                days={planDays}
                selectedDay={day}
                onSelect={setSelectedDay}
              />
              {listSlots([day], mealTypes).map((slot) => {
                const key = toSlotKey(slot)
                const meal = mealsByKey.get(key)
                if (!meal) {
                  return (
                    <EmptyMealCard
                      key={key}
                      mealType={slot.mealType}
                      isDisabled={isSwapping}
                      onFind={() => openSwap(slot)}
                    />
                  )
                }
                const isPinned = pinnedKeys.has(key)
                const isChanged = highlightedKeys.has(key)
                return (
                  <View
                    key={meal.id}
                    style={[styles.card, isChanged && styles.highlighted]}
                  >
                    <MealSummary
                      mealType={meal.mealType}
                      recipe={meal.recipe}
                      servingsNeeded={meal.servingsNeeded}
                      accessibilityHint={t('meal-hint')}
                      isKept={isPinned}
                      isChanged={isChanged}
                      actions={[
                        {
                          key: 'swap',
                          label: t('swap-action'),
                          icon: 'swap',
                          isDisabled: isSwapping,
                          onPress: () =>
                            openSwap({
                              ...slot,
                              currentCandidateId: meal.recipe.recipeVersionId,
                            }),
                        },
                        {
                          key: 'keep',
                          label: isPinned
                            ? t('unkeep-action')
                            : t('keep-action'),
                          icon: isPinned ? 'unlocked' : 'locked',
                          onPress: () =>
                            setPinnedKeys((previous) =>
                              toggleInSet(previous, key),
                            ),
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/cook/[planId]/[mealId]',
                          params: { planId, mealId: meal.id },
                        })
                      }
                    />
                  </View>
                )
              })}
              <DayCalories
                participants={participants}
                portions={meals
                  .filter(({ mealDate }) => mealDate === day)
                  .flatMap(({ portions }) => portions)}
              />
            </>
          )
        }}
      </QueryContent>
      {swapTarget && planQuery.data ? (
        <AlternativesSheet
          planId={planId}
          slot={swapTarget}
          currentCandidateId={swapTarget.currentCandidateId}
          choosingId={isSwapping ? swapRequest?.candidateId : undefined}
          onChoose={({ candidateId }) =>
            selectCandidate(
              {
                planId,
                revision: planQuery.data.revision,
                mealDate: swapTarget.mealDate,
                mealType: swapTarget.mealType,
                candidateId,
              },
              {
                onSuccess: () => highlight([swapTarget]),
                onSettled: closeSwap,
              },
            )
          }
          onClose={closeSwap}
        />
      ) : null}
      {replacement && planQuery.data ? (
        <ReplacementsSheet
          planId={planId}
          revision={planQuery.data.revision}
          title={replacement.title}
          targets={replacement.targets}
          meals={planQuery.data.meals}
          onPlanChanged={() => void planQuery.refetch()}
          onApplied={(slots) => {
            highlight(slots)
            closeReplacement()
          }}
          onClose={closeReplacement}
        />
      ) : null}
      {planQuery.data && planQuery.data.meals.length > 0 ? (
        <Button
          title={t('shopping-open')}
          onPress={() =>
            router.push({
              pathname: '/shopping-list/[planId]',
              params: { planId },
            })
          }
        />
      ) : null}
    </AppScreen>
  )
}
