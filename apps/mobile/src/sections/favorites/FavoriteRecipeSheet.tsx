import { useRecipePreview } from '@/api/queries/useRecipePreview'
import { RecipePreviewSheet } from '@/components/organisms/recipe/RecipePreviewSheet'

type FavoriteRecipeSheetProps = {
  recipeVersionId: string
  title: string
  onClose: () => void
}

export function FavoriteRecipeSheet({
  recipeVersionId,
  title,
  onClose,
}: FavoriteRecipeSheetProps) {
  const previewQuery = useRecipePreview(recipeVersionId)

  return (
    <RecipePreviewSheet title={title} query={previewQuery} onClose={onClose} />
  )
}
