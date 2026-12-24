import { hasLetterOrDigit } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { FOOD_KEY_MAX_LENGTH, FOOD_KEY_PATTERN } from '../catalog/constants.js'
import { AllergenCode } from '../generated/prisma/client.js'
import {
  DECLARATION_STATUSES,
  INGREDIENTS_TEXT_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
} from './constants.js'
import { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

const ALLERGEN_COUNT = Object.values(AllergenCode).length

function boundedText(maxLength: number) {
  return zod
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((value) => !value.includes('\0'), {
      message: 'Must not contain a NUL character',
    })
}

const labelTextSchema = boundedText(INGREDIENTS_TEXT_MAX_LENGTH).refine(
  hasLetterOrDigit,
  { message: 'Must contain a letter or a digit' },
)

const declarationSchema = zod.strictObject({
  allergen: zod.enum(AllergenCode),
  status: zod.enum(DECLARATION_STATUSES),
})

export const confirmProductSchema = zod.strictObject({
  foodKey: zod.string().max(FOOD_KEY_MAX_LENGTH).regex(FOOD_KEY_PATTERN),
  productName: boundedText(PRODUCT_NAME_MAX_LENGTH).nullable().optional(),
  ingredientsText: labelTextSchema,
  declarations: zod
    .array(declarationSchema)
    .length(ALLERGEN_COUNT)
    .refine(
      (declarations) =>
        new Set(declarations.map(({ allergen }) => allergen)).size ===
        ALLERGEN_COUNT,
      { message: 'Every allergen needs exactly one answer' },
    ),
})

export type ConfirmProductRequest = zod.infer<typeof confirmProductSchema>

export class DeclarationDto {
  @ApiProperty({ enum: AllergenCode }) allergen: AllergenCode
  @ApiProperty({ enum: DECLARATION_STATUSES }) status: string
}

export class ConfirmProductDto {
  @ApiProperty({ example: 'food:bread' }) foodKey: string
  @ApiProperty({
    type: String,
    maxLength: PRODUCT_NAME_MAX_LENGTH,
    nullable: true,
    required: false,
    description:
      'The name printed on the package; null clears it, leaving it out keeps the stored name',
  })
  productName?: string | null
  @ApiProperty({
    maxLength: INGREDIENTS_TEXT_MAX_LENGTH,
    description:
      'The complete ingredient list of the label; never-include items and custom allergies are searched in it',
  })
  ingredientsText: string
  @ApiProperty({
    type: DeclarationDto,
    isArray: true,
    description:
      'One answer for every allergen code; OTHER means the label lists an allergen that has no code',
  })
  declarations: DeclarationDto[]
}

export class ProductConfirmationDto {
  @ApiProperty() foodKey: string
  @ApiProperty() foodRevision: number
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The name printed on the package; null when none was given',
  })
  productName: string | null
  @ApiProperty({ enum: AllergenCode, isArray: true }) allergens: AllergenCode[]
  @ApiProperty({ enum: AllergenCode, isArray: true })
  mayContain: AllergenCode[]
  @ApiProperty() ingredientsText: string
  @ApiProperty({ format: 'date-time' }) confirmedAt: string
  @ApiProperty({
    format: 'date-time',
    description: 'From this moment the confirmation no longer counts',
  })
  expiresAt: string
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Pictures of the confirmed food revision, smallest first; empty when there is none',
  })
  images: CatalogImageDto[]
}

export class ProductConfirmationListDto {
  @ApiProperty({ type: ProductConfirmationDto, isArray: true })
  items: ProductConfirmationDto[]
}

export class ConfirmableFoodDto {
  @ApiProperty({ example: 'food:bread' }) foodKey: string
  @ApiProperty() foodRevision: number
  @ApiProperty() name: string
  @ApiProperty({
    description: 'Published dishes that use this food',
  })
  recipeCount: number
  @ApiProperty({
    description:
      'Published dishes in which this is the only food whose allergen status depends on the brand',
  })
  onlyUnverifiedCount: number
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Pictures of this food revision, smallest first; empty when there is none',
  })
  images: CatalogImageDto[]
}

export class ConfirmableFoodListDto {
  @ApiProperty({ type: ConfirmableFoodDto, isArray: true })
  items: ConfirmableFoodDto[]
}
