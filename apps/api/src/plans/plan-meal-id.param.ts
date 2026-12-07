import { Param, ParseUUIDPipe } from '@nestjs/common'

import { planMealNotFound } from './plans.errors.js'

export const PlanMealId = () =>
  Param('mealId', new ParseUUIDPipe({ exceptionFactory: planMealNotFound }))
