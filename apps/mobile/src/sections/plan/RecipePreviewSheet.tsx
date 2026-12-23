import { useTranslation } from 'react-i18next'

import { useRecipePreview } from '@/api/queries/useRecipePreview'
import type { PlanCandidate } from '@/api/types'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { QueryContent } from '@/components/molecules/QueryContent'
import { SectionCard } from '@/components/molecules/SectionCard'
import { RecipeIngredients } from '@/components/organisms/recipe/RecipeIngredients'
import { RecipeSteps } from '@/components/organisms/recipe/RecipeSteps'

type RecipePreviewSheetProps = {
  recipeVersionId: string
  title: string
  portions: PlanCandidate['portions']
  onClose: () => void
}

export function RecipePreviewSheet({
  recipeVersionId,
  title,
  portions,
  onClose,
}: RecipePreviewSheetProps) {
  const { t } = useTranslation('plan')
  const previewQuery = useRecipePreview(recipeVersionId)

  return (
    <BottomSheet title={title} closeLabel={t('recipe-close')} onClose={onClose}>
      <QueryContent
        query={previewQuery}
        failureMessage={t('recipe-failure')}
        retryLabel={t('retry')}
      >
        {({ recipe, ingredients, steps }) => (
          <>
            <CatalogImage images={recipe.images} size="hero" />
            <Text variant="subtitle" color="textMuted">
              {t('recipe-meta', {
                cuisine: recipe.cuisine,
                minutes: recipe.totalMinutes,
                count: recipe.servings,
              })}
            </Text>
            {portions.length > 0 ? (
              <SectionCard title={t('recipe-portions')}>
                {portions.map(({ personId, name, factor, kcal }) => (
                  <Text key={personId} variant="body">
                    {t('menu-portion', {
                      name,
                      factor,
                      kcal: Math.round(kcal),
                    })}
                  </Text>
                ))}
              </SectionCard>
            ) : null}
            <RecipeIngredients ingredients={ingredients} />
            <RecipeSteps steps={steps} ingredients={ingredients} />
          </>
        )}
      </QueryContent>
    </BottomSheet>
  )
}
