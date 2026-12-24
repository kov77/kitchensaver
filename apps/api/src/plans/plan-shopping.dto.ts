import { FOOD_STATES, MEAL_TYPES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'

import { SHOPPING_DEPARTMENTS } from './constants.js'
import { PlanMealReviewDto } from './plan-meal-detail.dto.js'
import { ShoppingManualItemDto } from './plan-shopping-items.dto.js'
import { ShoppingItemMarkDto } from './plan-shopping-marks.dto.js'
import { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

export class ShoppingContributionDto {
  @ApiProperty({ format: 'uuid' }) mealId: string
  @ApiProperty({
    description:
      'Required grams this meal needs, to 0.1 g; rounded on its own, so the parts can differ from the item total by the rounding',
  })
  requiredG: number
  @ApiProperty({ description: 'Optional grams this meal needs, to 0.1 g' })
  optionalG: number
  @ApiProperty({
    description: 'True when a line of this meal has no usable amount',
  })
  unmeasured: boolean
}

export class ShoppingListItemDto {
  @ApiProperty() foodKey: string
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Pictures of the newest food revision the lines use, smallest first',
  })
  images: CatalogImageDto[]
  @ApiProperty({ enum: FOOD_STATES }) form: string
  @ApiProperty() name: string
  @ApiProperty({
    enum: SHOPPING_DEPARTMENTS,
    description:
      'The store section of the newest food revision the lines use; a food group the API does not know is OTHER',
  })
  department: string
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
  @ApiProperty({
    type: String,
    isArray: true,
    format: 'uuid',
    description:
      'The meals among mealIds whose review is required; the app must not present the item as a plain recommendation to buy while this list is not empty',
  })
  reviewMealIds: string[]
  @ApiProperty({
    type: String,
    isArray: true,
    format: 'uuid',
    description:
      'The meals among reviewMealIds that wait for the label of this food: its allergen status depends on the brand and no current confirmation of the account covers it',
  })
  labelCheckMealIds: string[]
  @ApiProperty({
    type: ShoppingContributionDto,
    isArray: true,
    description:
      'What each meal of mealIds adds to the item, in the same order',
  })
  contributions: ShoppingContributionDto[]
  @ApiProperty({
    type: ShoppingItemMarkDto,
    nullable: true,
    description:
      'The mark of this food and form in the plan, or null; a mark of a food that left the list is kept and shows again when the food comes back',
  })
  mark: ShoppingItemMarkDto | null
}

export class ShoppingListMealDto {
  @ApiProperty({ format: 'uuid' }) mealId: string
  @ApiProperty({ format: 'date' }) mealDate: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty({ description: 'The title of the recipe the meal uses' })
  title: string
  @ApiProperty({
    description:
      'True when the recipe was retired for a safety defect (the same fact as in the meal detail)',
  })
  instructionsWithheld: boolean
  @ApiProperty({
    type: PlanMealReviewDto,
    description:
      'The live review of the meal, the same rules as the meal detail (D067, D070)',
  })
  review: PlanMealReviewDto
}

export class PlanShoppingListDto {
  @ApiProperty({
    description: 'The plan revision the list was derived from',
  })
  revision: number
  @ApiProperty({
    type: ShoppingListMealDto,
    isArray: true,
    description: 'The meals the list was built from, in plan order',
  })
  meals: ShoppingListMealDto[]
  @ApiProperty({ type: ShoppingListItemDto, isArray: true })
  items: ShoppingListItemDto[]
  @ApiProperty({
    type: ShoppingManualItemDto,
    isArray: true,
    description: 'The own items of the person, oldest first',
  })
  manualItems: ShoppingManualItemDto[]
}
