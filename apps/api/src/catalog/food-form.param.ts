import { Param, ParseEnumPipe } from '@nestjs/common'

import { FoodForm } from '../generated/prisma/client.js'
import { foodNotFound } from './catalog.errors.js'

export const FoodFormParam = () =>
  Param(
    'form',
    new ParseEnumPipe(FoodForm, { exceptionFactory: () => foodNotFound() }),
  )
