import { Param, ParseUUIDPipe } from '@nestjs/common'

import { recipeNotFound } from '../recipe-marks/recipe-marks.errors.js'

export const RecipeVersionId = () =>
  Param(
    'recipeVersionId',
    new ParseUUIDPipe({ exceptionFactory: recipeNotFound }),
  )
