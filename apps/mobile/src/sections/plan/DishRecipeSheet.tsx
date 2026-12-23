import { useRecipePreview } from '@/api/queries/useRecipePreview'
import type { PlanCandidate } from '@/api/types'
import { RecipePreviewSheet } from '@/components/organisms/recipe/RecipePreviewSheet'

type DishRecipeSheetProps = {
  recipeVersionId: string
  title: string
  portions: PlanCandidate['portions']
  onClose: () => void
}

export function DishRecipeSheet({
  recipeVersionId,
  title,
  portions,
  onClose,
}: DishRecipeSheetProps) {
  const previewQuery = useRecipePreview(recipeVersionId)

  return (
    <RecipePreviewSheet
      title={title}
      query={previewQuery}
      portions={portions}
      onClose={onClose}
    />
  )
}
