import { MEAL_TYPES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { pageQueryShape } from '../common/constants.js'
import { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

export const addRecipeMarkSchema = zod.strictObject({
  recipeId: zod.uuid(),
})

export const listRecipeMarksQuerySchema = zod.object(pageQueryShape)

export type AddRecipeMarkRequest = zod.infer<typeof addRecipeMarkSchema>
export type ListRecipeMarksQuery = zod.infer<typeof listRecipeMarksQuerySchema>

export class RecipeMarkDto {
  @ApiProperty({ format: 'uuid' }) recipeId: string
  @ApiProperty({ format: 'uuid' }) recipeVersionId: string
  @ApiProperty() slug: string
  @ApiProperty() title: string
  @ApiProperty() summary: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty() cuisine: string
  @ApiProperty() difficulty: number
  @ApiProperty() totalMinutes: number
  @ApiProperty() activeMinutes: number
  @ApiProperty() isVegetarian: boolean
  @ApiProperty() isVegan: boolean
  @ApiProperty({ format: 'date-time' }) markedAt: string
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Pictures of the published version shown, smallest first; empty when there is none',
  })
  images: CatalogImageDto[]
}

export class RecipeMarkListDto {
  @ApiProperty({ type: RecipeMarkDto, isArray: true })
  items: RecipeMarkDto[]
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Pass as cursor to get the next page; null on the last page',
  })
  nextCursor: string | null
}

export class FavoriteIdsDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    isArray: true,
    description:
      'Every recipe in the favorites of the account, oldest mark first',
  })
  recipeIds: string[]
}
