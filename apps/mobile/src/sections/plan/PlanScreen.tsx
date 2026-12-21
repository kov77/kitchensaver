import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlan } from '@/api/queries/usePlan'
import { useSelectCandidate } from '@/api/queries/useSelectCandidate'
import type { PlanMeal } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'
import {
  formatDisplayDay,
  formatPlanPeriod,
  parseIsoDate,
  toIsoDate,
} from '@/utils/dates'
import { useOpenValue } from '@/utils/useOpen'

import { AlternativesSheet } from './AlternativesSheet'
import { MEAL_LABEL_KEYS, PLAN_STATUS_LABEL_KEYS } from './constants'
import { DayStrip } from './DayStrip'
import { MealSummary } from './MealSummary'
import { styles } from './PlanScreen.styles'
import { ReplacementsSheet } from './ReplacementsSheet'
import type { Replacement } from './types'
import { getMealsOfDay, listPlanDays, toSlotKey } from './utils'

export function PlanScreen() {
  const { t } = useTranslation('plan')
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const router = useRouter()
  const planQuery = usePlan(planId)
  useRefetchOnForeground(planQuery.refetch)
  const { goBack } = useLeaveScreen('/')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [swapMeal, { open: openSwap, close: closeSwap }] =
    useOpenValue<PlanMeal>()
  const { mutate: selectCandidate, isPending: isSwapping } =
    useSelectCandidate()
  const [pinnedKeys, setPinnedKeys] = useState<ReadonlySet<string>>(new Set())
  const [replacement, { open: openReplacement, close: closeReplacement }] =
    useOpenValue<Replacement>()

  const togglePin = (key: string) =>
    setPinnedKeys((previous) => {
      const next = new Set(previous)
      if (!next.delete(key)) next.add(key)
      return next
    })

  return (
    <AppScreen>
      <BackHeader label={t('back')} onBack={goBack} />
      <QueryContent
        query={planQuery}
        failureMessage={t('detail-failure')}
        retryLabel={t('retry')}
      >
        {({
          label,
          status,
          periodStart,
          days,
          extraPortions,
          mealTypes,
          meals,
        }) => {
          const period = formatPlanPeriod(periodStart, days)
          const planDays = listPlanDays(periodStart, days)
          const today = toIsoDate(new Date())
          const day =
            planDays.find((planDay) => planDay === selectedDay) ??
            planDays.find((planDay) => planDay === today) ??
            planDays[0] ??
            periodStart
          const dayMeals = getMealsOfDay(meals, day)
          const statusLabel = t(PLAN_STATUS_LABEL_KEYS[status])
          const isEditable = status !== 'ARCHIVED'
          const unpinnedSlots = (slotDays: readonly string[]) =>
            slotDays
              .flatMap((mealDate) =>
                mealTypes.map((mealType) => ({ mealDate, mealType })),
              )
              .filter((slot) => !pinnedKeys.has(toSlotKey(slot)))
          const dayTargets = unpinnedSlots([day])
          const planTargets = unpinnedSlots(planDays)
          return (
            <>
              <ScreenHeader
                title={label ?? period}
                subtitle={label ? `${period} · ${statusLabel}` : statusLabel}
              />
              {status === 'ARCHIVED' ? (
                <Text variant="body" color="warning">
                  {t('detail-archived')}
                </Text>
              ) : null}
              {extraPortions > 0 ? (
                <Text variant="subtitle" color="textMuted">
                  {t('detail-extra', { count: extraPortions })}
                </Text>
              ) : null}
              {isEditable ? (
                <View style={styles.tools}>
                  <IconButton
                    icon="refresh"
                    accessibilityLabel={t('replace-day', {
                      day: formatDisplayDay(parseIsoDate(day)),
                    })}
                    isDisabled={dayTargets.length === 0}
                    onPress={() =>
                      openReplacement({
                        title: t('replace-day', {
                          day: formatDisplayDay(parseIsoDate(day)),
                        }),
                        targets: dayTargets,
                      })
                    }
                  />
                  <IconButton
                    icon="shuffle"
                    accessibilityLabel={t('replace-week')}
                    isDisabled={planTargets.length === 0}
                    onPress={() =>
                      openReplacement({
                        title: t('replace-week'),
                        targets: planTargets,
                      })
                    }
                  />
                </View>
              ) : null}
              <DayStrip
                days={planDays}
                selectedDay={day}
                onSelect={setSelectedDay}
              />
              {dayMeals.length === 0 ? (
                <Text variant="body" color="textMuted">
                  {t('day-empty')}
                </Text>
              ) : null}
              {dayMeals.map((meal) => {
                const key = toSlotKey(meal)
                const isPinned = pinnedKeys.has(key)
                const { title } = meal.recipe
                return (
                  <View key={meal.id} style={styles.card}>
                    <MealSummary
                      mealType={meal.mealType}
                      recipe={meal.recipe}
                      servingsNeeded={meal.servingsNeeded}
                      accessibilityHint={t('meal-hint')}
                      actions={
                        isEditable ? (
                          <>
                            <IconButton
                              icon="swap"
                              accessibilityLabel={t('swap-title', {
                                meal: t(MEAL_LABEL_KEYS[meal.mealType]),
                              })}
                              isDisabled={isSwapping}
                              onPress={() => openSwap(meal)}
                            />
                            <IconButton
                              icon={isPinned ? 'pinOn' : 'pin'}
                              accessibilityLabel={
                                isPinned
                                  ? t('pin-remove', { title })
                                  : t('pin-add', { title })
                              }
                              onPress={() => togglePin(key)}
                            />
                          </>
                        ) : null
                      }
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
            </>
          )
        }}
      </QueryContent>
      {swapMeal && planQuery.data ? (
        <AlternativesSheet
          planId={planId}
          slot={swapMeal}
          currentCandidateId={swapMeal.recipe.recipeVersionId}
          onChoose={({ candidateId }) => {
            selectCandidate({
              planId,
              revision: planQuery.data.revision,
              mealDate: swapMeal.mealDate,
              mealType: swapMeal.mealType,
              candidateId,
            })
            closeSwap()
          }}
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
