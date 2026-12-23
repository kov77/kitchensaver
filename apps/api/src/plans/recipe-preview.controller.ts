import { Controller, Get } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'

import { RecipePreviewDto } from './recipe-preview.dto.js'
import { RecipePreviewService } from './recipe-preview.service.js'
import { RecipeVersionId } from './recipe-version-id.param.js'

@ApiTags('recipes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('recipes')
export class RecipePreviewController {
  constructor(private readonly previews: RecipePreviewService) {}

  @Get(':recipeVersionId')
  @ApiOkResponse({
    type: RecipePreviewDto,
    description:
      'A published recipe version with its ingredients and steps, to look at before it is chosen',
  })
  @ApiNotFoundResponse({
    description: 'RECIPE_NOT_FOUND, also for a version that is not published',
  })
  get(@RecipeVersionId() recipeVersionId: string) {
    return this.previews.get(recipeVersionId)
  }
}
