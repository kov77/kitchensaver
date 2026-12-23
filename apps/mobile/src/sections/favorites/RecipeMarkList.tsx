import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useClearRecipeMark } from '@/api/queries/useClearRecipeMark'
import { useRecipeMarks } from '@/api/queries/useRecipeMarks'
import type { RecipeMarkValue } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { getErrorMessage } from '@/utils/errors'

import { RECIPE_MARK_TABS } from './constants'
import { styles } from './FavoritesScreen.styles'
import { RecipeMarkCard } from './RecipeMarkCard'

type RecipeMarkListProps = {
  mark: RecipeMarkValue
  emptyText: string
}

export function RecipeMarkList({ mark, emptyText }: RecipeMarkListProps) {
  const { t } = useTranslation('favorites')
  const query = useRecipeMarks(mark)
  const clearMark = useClearRecipeMark()
  const {
    data,
    isError,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = query

  if (!data) {
    return isError ? (
      <LoadFailure
        message={t('failure')}
        retryLabel={t('retry')}
        isRetrying={isFetching}
        onRetry={() => void refetch()}
      />
    ) : (
      <Spinner />
    )
  }

  const recipes = data.pages.flatMap(({ items }) => items)

  return (
    <View style={styles.list}>
      {clearMark.error ? (
        <FormMessage message={getErrorMessage(clearMark.error)} />
      ) : null}
      {recipes.length === 0 ? (
        <Text variant="body" color="textMuted">
          {emptyText}
        </Text>
      ) : null}
      {recipes.map((recipe) => (
        <RecipeMarkCard
          key={recipe.recipeId}
          recipe={recipe}
          isDisabled={clearMark.isPending}
          isRemoving={
            clearMark.isPending &&
            clearMark.variables.recipeId === recipe.recipeId
          }
          removeTitle={t(RECIPE_MARK_TABS[mark].removeTitleKey, {
            title: recipe.title,
          })}
          removeMessage={t(RECIPE_MARK_TABS[mark].removeMessageKey)}
          onRemove={(onSettled) => {
            clearMark.reset()
            clearMark.mutate({ mark, recipeId: recipe.recipeId }, { onSettled })
          }}
        />
      ))}
      {hasNextPage ? (
        <Button
          title={t('load-more')}
          variant="secondary"
          isLoading={isFetchingNextPage}
          onPress={() => void fetchNextPage()}
        />
      ) : null}
    </View>
  )
}
