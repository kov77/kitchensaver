import { useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanMeal } from '@/api/queries/usePlanMeal'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { RecipeIngredients } from '@/components/organisms/recipe/RecipeIngredients'
import { RecipeSteps } from '@/components/organisms/recipe/RecipeSteps'
import { AppScreen } from '@/components/templates/AppScreen'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { useRefetchOnForeground } from '@/core/useRefetchOnForeground'

import { styles } from './CookScreen.styles'
import { CookWarnings } from './CookWarnings'
import { NutritionNote } from './NutritionNote'
import { PortionCard } from './PortionCard'
import { RecipeMarkActions } from './RecipeMarkActions'
import { ReviewNotice } from './ReviewNotice'

export function CookScreen() {
  const { t } = useTranslation('cook')
  const { planId, mealId } = useLocalSearchParams<{
    planId: string
    mealId: string
  }>()
  const mealQuery = usePlanMeal({ planId, mealId })
  useRefetchOnForeground(mealQuery.refetch)
  const { goBack, leave } = useLeaveScreen({
    pathname: '/plan/[planId]',
    params: { planId },
  })
  const { data: loadedMeal } = mealQuery

  return (
    <AppScreen>
      <ScreenHeader
        title={loadedMeal?.recipe.title}
        back={{ label: t('back'), onPress: goBack }}
      />
      <QueryContent
        query={mealQuery}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {(meal) => (
          <>
            <CatalogImage images={meal.recipe.images} size="hero" />
            <View style={styles.summary}>
              <Text variant="subtitle" color="textMuted">
                {[
                  t('meta', {
                    cuisine: meal.recipe.cuisine,
                    minutes: meal.recipe.totalMinutes,
                  }),
                  t('meta-active', { minutes: meal.recipe.activeMinutes }),
                  t('servings', { count: meal.servingsNeeded }),
                ].join(' · ')}
              </Text>
              <CookWarnings
                portions={meal.portions}
                warnings={meal.review.warnings}
              />
            </View>
            <ReviewNotice review={meal.review} portions={meal.portions} />
            <View style={styles.section}>
              <Text variant="button" accessibilityRole="header">
                {t('portions-title')}
              </Text>
              {meal.portions.map((portion) => (
                <PortionCard key={portion.personId} portion={portion} />
              ))}
            </View>
            <RecipeIngredients ingredients={meal.ingredients} />
            {meal.review.required || meal.instructionsWithheld ? (
              <Text variant="body" color="warning">
                {meal.instructionsWithheld
                  ? t('steps-withheld')
                  : t('steps-hidden')}
              </Text>
            ) : (
              <RecipeSteps steps={meal.steps} ingredients={meal.ingredients} />
            )}
            <NutritionNote nutrition={meal.nutrition} />
            {!meal.review.required &&
            !meal.review.warnings.includes('NO_RESTRICTIONS_CHECKED') ? (
              <Text variant="subtitle" color="textMuted">
                {t('check-note')}
              </Text>
            ) : null}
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
    </AppScreen>
  )
}
