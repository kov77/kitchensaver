import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { SHOPPING_ITEM_LIMITS } from './constants.js'

export const putShoppingItemSchema = zod.strictObject({
  name: zod.string().trim().min(1).max(SHOPPING_ITEM_LIMITS.nameMaxLength),
  quantity: zod
    .string()
    .trim()
    .min(1)
    .max(SHOPPING_ITEM_LIMITS.quantityMaxLength)
    .nullable(),
  collected: zod.boolean(),
  revision: zod.number().int().min(1).nullable(),
})

export const deleteShoppingItemQuerySchema = zod.strictObject({
  revision: zod.coerce.number().int().min(1),
})

export type PutShoppingItemRequest = zod.infer<typeof putShoppingItemSchema>

export type DeleteShoppingItemQuery = zod.infer<
  typeof deleteShoppingItemQuerySchema
>

export class ShoppingManualItemDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Chosen by the app, so a repeated request does not add twice',
  })
  id: string
  @ApiProperty() name: string
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Free text such as 2 packs; not used in any calculation',
  })
  quantity: string | null
  @ApiProperty() collected: boolean
  @ApiProperty() revision: number
  @ApiProperty({ format: 'date-time' }) createdAt: string
}
