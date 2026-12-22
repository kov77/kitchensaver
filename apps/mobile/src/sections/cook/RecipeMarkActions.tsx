import { useTranslation } from 'react-i18next'

import { useClearRecipeMark } from '@/api/queries/useClearRecipeMark'
import { useSetRecipeMark } from '@/api/queries/useSetRecipeMark'
import type { RecipeMarkValue } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { FormMessage } from '@/components/molecules/FormMessage'
import { getErrorMessage } from '@/utils/errors'

type RecipeMarkActionsProps = {
  recipeId: string
  currentMark: RecipeMarkValue | null
}

export function RecipeMarkActions({
  recipeId,
  currentMark,
}: RecipeMarkActionsProps) {
  const { t } = useTranslation('cook')
  const setMark = useSetRecipeMark()
  const clearMark = useClearRecipeMark()
  const isBusy = setMark.isPending || clearMark.isPending
  const pendingMark = [setMark, clearMark].find(({ isPending }) => isPending)
    ?.variables?.mark
  const error = setMark.error ?? clearMark.error

  const toggle = (mark: RecipeMarkValue) => {
    setMark.reset()
    clearMark.reset()
    if (currentMark === mark) clearMark.mutate({ mark, recipeId })
    else setMark.mutate({ mark, recipeId })
  }

  return (
    <>
      {error ? <FormMessage message={getErrorMessage(error)} /> : null}
      <Button
        title={
          currentMark === 'FAVORITE' ? t('favorite-remove') : t('favorite-add')
        }
        variant="secondary"
        isLoading={pendingMark === 'FAVORITE'}
        isDisabled={isBusy}
        onPress={() => toggle('FAVORITE')}
      />
      <Button
        title={
          currentMark === 'NOT_FOR_ME'
            ? t('not-for-me-remove')
            : t('not-for-me-add')
        }
        variant="secondary"
        isLoading={pendingMark === 'NOT_FOR_ME'}
        isDisabled={isBusy}
        onPress={() => toggle('NOT_FOR_ME')}
      />
    </>
  )
}
