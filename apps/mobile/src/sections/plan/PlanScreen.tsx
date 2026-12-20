import { useLocalSearchParams, useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlan } from '@/api/queries/usePlan'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { SectionCard } from '@/components/molecules/SectionCard'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'
import { formatDisplayDay, formatPlanPeriod, parseIsoDate } from '@/utils/dates'

import { PLAN_STATUS_LABEL_KEYS } from './constants'
import { PlanMealRow } from './PlanMealRow'
import { styles } from './PlanScreen.styles'
import { getMealsOfDay, listPlanDays } from './utils'

export function PlanScreen() {
  const { t } = useTranslation('plan')
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const router = useRouter()
  const planQuery = usePlan(planId)
  useRefetchOnForeground(planQuery.refetch)
  const { goBack } = useLeaveScreen('/plans')

  return (
    <AppScreen>
      <BackHeader label={t('back')} onBack={goBack} />
      <QueryContent
        query={planQuery}
        failureMessage={t('detail-failure')}
        retryLabel={t('retry')}
      >
        {({ label, status, periodStart, days, extraPortions, meals }) => {
          const period = formatPlanPeriod(periodStart, days)
          const statusLabel = t(PLAN_STATUS_LABEL_KEYS[status])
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
              {listPlanDays(periodStart, days).map((mealDate) => {
                const dayMeals = getMealsOfDay(meals, mealDate)
                return (
                  <SectionCard
                    key={mealDate}
                    title={formatDisplayDay(parseIsoDate(mealDate))}
                  >
                    {dayMeals.length === 0 ? (
                      <Text variant="body" color="textMuted">
                        {t('day-empty')}
                      </Text>
                    ) : (
                      <View style={styles.meals}>
                        {dayMeals.map((meal) => (
                          <PlanMealRow
                            key={meal.id}
                            meal={meal}
                            onPress={() =>
                              router.push({
                                pathname: '/cook/[planId]/[mealId]',
                                params: { planId, mealId: meal.id },
                              })
                            }
                          />
                        ))}
                      </View>
                    )}
                  </SectionCard>
                )
              })}
            </>
          )
        }}
      </QueryContent>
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
