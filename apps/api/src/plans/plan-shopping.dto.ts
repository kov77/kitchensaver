import { FOOD_STATES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'

export class ShoppingListItemDto {
  @ApiProperty() foodKey: string
  @ApiProperty({ enum: FOOD_STATES }) form: string
  @ApiProperty() name: string
  @ApiProperty({
    description: 'Grams of the lines the recipes require, to 0.1 g',
  })
  requiredG: number
  @ApiProperty({
    description: 'Grams of the optional lines, to 0.1 g, listed apart',
  })
  optionalG: number
  @ApiProperty({
    description:
      'True when a line has no usable amount (0 g in the recipe, or 0.0 g after scaling); the app asks the person to check the recipe instead of showing 0 g',
  })
  unmeasured: boolean
  @ApiProperty({
    type: String,
    isArray: true,
    format: 'uuid',
    description: 'The meals of the plan that need this food',
  })
  mealIds: string[]
}

export class PlanShoppingListDto {
  @ApiProperty({
    description: 'The plan revision the list was derived from',
  })
  revision: number
  @ApiProperty({ type: ShoppingListItemDto, isArray: true })
  items: ShoppingListItemDto[]
}
