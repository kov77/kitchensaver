import { Module } from '@nestjs/common'

import { DislikedRecipesController } from './disliked-recipes.controller.js'
import { FavoritesController } from './favorites.controller.js'
import { RecipeMarksService } from './recipe-marks.service.js'

@Module({
  controllers: [FavoritesController, DislikedRecipesController],
  providers: [RecipeMarksService],
  exports: [RecipeMarksService],
})
export class RecipeMarksModule {}
