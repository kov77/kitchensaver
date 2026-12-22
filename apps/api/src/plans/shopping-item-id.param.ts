import { Param, ParseUUIDPipe } from '@nestjs/common'

import { shoppingItemNotFound } from './plans.errors.js'

export const ShoppingItemId = () =>
  Param(
    'itemId',
    new ParseUUIDPipe({ exceptionFactory: () => shoppingItemNotFound() }),
  )
