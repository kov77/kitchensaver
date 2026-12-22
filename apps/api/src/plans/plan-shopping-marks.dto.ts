import { FOOD_STATES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { SHOPPING_MARK_MAX_GRAMS, SHOPPING_MARK_STATES } from './constants.js'

const markedGramsSchema = zod.number().min(0).max(SHOPPING_MARK_MAX_GRAMS)

export const putShoppingMarkSchema = zod.strictObject({
  state: zod.enum(SHOPPING_MARK_STATES),
  requiredG: markedGramsSchema,
  optionalG: markedGramsSchema,
  revision: zod.number().int().min(1).nullable(),
})

export const deleteShoppingMarkQuerySchema = zod.strictObject({
  revision: zod.coerce.number().int().min(1),
})

export type PutShoppingMarkRequest = zod.infer<typeof putShoppingMarkSchema>

export type DeleteShoppingMarkQuery = zod.infer<
  typeof deleteShoppingMarkQuerySchema
>

export class ShoppingMarkDto {
  @ApiProperty() foodKey: string
  @ApiProperty({ enum: FOOD_STATES }) form: string
  @ApiProperty({ enum: SHOPPING_MARK_STATES }) state: string
  @ApiProperty({
    description: 'Required grams the list showed when the mark was made',
  })
  requiredG: number
  @ApiProperty({
    description: 'Optional grams the list showed when the mark was made',
  })
  optionalG: number
  @ApiProperty({ format: 'date-time' }) markedAt: string
  @ApiProperty({
    description:
      'Starts at 1 and grows with every change; send it back to change or remove the mark',
  })
  revision: number
}

export class ShoppingItemMarkDto {
  @ApiProperty({ enum: SHOPPING_MARK_STATES }) state: string
  @ApiProperty() requiredG: number
  @ApiProperty() optionalG: number
  @ApiProperty({ format: 'date-time' }) markedAt: string
  @ApiProperty() revision: number
  @ApiProperty({
    description:
      'Required grams the plan needs now beyond the marked amount, to 0.1 g; above 0 asks the person to check the rest, always 0 for EXCLUDED or an unmeasured item',
  })
  moreRequiredG: number
  @ApiProperty({
    description:
      'Optional grams the plan needs now beyond the marked amount, to 0.1 g',
  })
  moreOptionalG: number
}
