import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { QueryContent } from '@/components/molecules/QueryContent'
import { SectionCard } from '@/components/molecules/SectionCard'
import type { PreviewPortion, RecipePreviewData } from '@/core/types'

import { RecipeIngredients } from './RecipeIngredients'
import { RecipeSteps } from './RecipeSteps'

type RecipePreviewSheetProps = {
  title: string
  query: UseQueryResult<RecipePreviewData>
  portions?: readonly PreviewPortion[]
  onClose: () => void
}

export function RecipePreviewSheet({
  title,
  query,
  portions = [],
  onClose,
}: RecipePreviewSheetProps) {
  const { t } = useTranslation('plan')

  return (
    <BottomSheet title={title} closeLabel={t('recipe-close')} onClose={onClose}>
      <QueryContent
        query={query}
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
