import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { RecipeId } from './recipe-id.param.js'
import {
  type AddRecipeMarkRequest,
  addRecipeMarkSchema,
  type ListRecipeMarksQuery,
  listRecipeMarksQuerySchema,
  RecipeMarkDto,
  RecipeMarkIdsDto,
  RecipeMarkListDto,
} from './recipe-marks.dto.js'
import { RecipeMarksService } from './recipe-marks.service.js'

@ApiTags('favorites')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly recipeMarks: RecipeMarksService) {}

  @Get()
  @ApiOkResponse({ type: RecipeMarkListDto })
  list(
    @CurrentAccount() accountId: string,
    @Query({ schema: listRecipeMarksQuerySchema }) query: ListRecipeMarksQuery,
  ) {
    return this.recipeMarks.list('favorite', accountId, query)
  }

  @Get('ids')
  @ApiOkResponse({ type: RecipeMarkIdsDto })
  ids(@CurrentAccount() accountId: string) {
    return this.recipeMarks.ids('favorite', accountId)
  }

  @Post()
  @HttpCode(200)
  @ApiOkResponse({
    type: RecipeMarkDto,
    description:
      'Adds the recipe to the favorites, and removes it from the Not For Me list in the same transaction; repeating the call changes nothing',
  })
  @ApiNotFoundResponse({ description: 'RECIPE_NOT_FOUND' })
  add(
    @CurrentAccount() accountId: string,
    @Body({ schema: addRecipeMarkSchema }) { recipeId }: AddRecipeMarkRequest,
  ) {
    return this.recipeMarks.add('favorite', accountId, recipeId)
  }

  @Delete(':recipeId')
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Also when the recipe was not in the list',
  })
  @ApiNotFoundResponse({ description: 'RECIPE_NOT_FOUND for a malformed id' })
  async remove(
    @CurrentAccount() accountId: string,
    @RecipeId() recipeId: string,
  ) {
    await this.recipeMarks.remove('favorite', accountId, recipeId)
  }
}
