import { Param, ParseUUIDPipe } from '@nestjs/common'

import { recipeNotFound } from './recipe-marks.errors.js'

export const RecipeId = () =>
  Param('recipeId', new ParseUUIDPipe({ exceptionFactory: recipeNotFound }))
