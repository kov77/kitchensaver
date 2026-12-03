import { Param, ParseUUIDPipe } from '@nestjs/common'

import { planNotFound } from './plans.errors.js'

export const PlanId = () =>
  Param('id', new ParseUUIDPipe({ exceptionFactory: planNotFound }))
