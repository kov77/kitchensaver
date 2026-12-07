import { useLocalSearchParams, useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanMeal } from '@/api/queries/usePlanMeal'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { styles } from './CookScreen.styles'
import { IngredientList } from './IngredientList'
import { NutritionNote } from './NutritionNote'
import { PortionCard } from './PortionCard'
import { RecipeMarkActions } from './RecipeMarkActions'
import { ReviewNotice } from './ReviewNotice'
import { StepList } from './StepList'

export function CookScreen() {
  const { t } = useTranslation('cook')
  const { planId, mealId } = useLocalSearchParams<{
    planId: string
    mealId: string
  }>()
  const router = useRouter()
  const mealQuery = usePlanMeal({ planId, mealId })
  useRefetchOnForeground(mealQuery.refetch)
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  return (
    <AppScreen>
      <QueryContent
        query={mealQuery}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {(meal) => (
          <>
            <ScreenHeader
              title={meal.recipe.title}
              subtitle={t('meta', {
                cuisine: meal.recipe.cuisine,
                minutes: meal.recipe.totalMinutes,
              })}
            />
            <Text variant="subtitle" color="textMuted">
              {t('meta-active', { minutes: meal.recipe.activeMinutes })} ·{' '}
              {t('servings', { count: meal.servingsNeeded })}
            </Text>
            <ReviewNotice review={meal.review} portions={meal.portions} />
            <View style={styles.section}>
              <Text variant="button" accessibilityRole="header">
                {t('portions-title')}
              </Text>
              {meal.portions.map((portion) => (
                <PortionCard key={portion.personId} portion={portion} />
              ))}
            </View>
            <IngredientList
              ingredients={meal.ingredients}
              servings={meal.servingsNeeded}
            />
            {meal.review.required || meal.instructionsWithheld ? (
              <Text variant="body" color="warning">
                {meal.instructionsWithheld
                  ? t('steps-withheld')
                  : t('steps-hidden')}
              </Text>
            ) : (
              <StepList steps={meal.steps} ingredients={meal.ingredients} />
            )}
            <NutritionNote nutrition={meal.nutrition} />
            <View style={styles.actions}>
              <RecipeMarkActions
                recipeId={meal.recipe.recipeId}
                currentMark={meal.recipeMark}
              />
              <Button title={t('done')} onPress={leave} />
            </View>
          </>
        )}
      </QueryContent>
      {mealQuery.data ? null : (
        <Button title={t('done')} variant="secondary" onPress={leave} />
      )}
    </AppScreen>
  )
}
