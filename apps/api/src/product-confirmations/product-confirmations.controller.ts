import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { FoodKey } from '../catalog/food-key.param.js'
import {
  ConfirmableFoodListDto,
  ConfirmProductDto,
  type ConfirmProductRequest,
  confirmProductSchema,
  ProductConfirmationDto,
  ProductConfirmationListDto,
} from './product-confirmations.dto.js'
import { ProductConfirmationsService } from './product-confirmations.service.js'

@ApiTags('product-confirmations')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('product-confirmations')
export class ProductConfirmationsController {
  constructor(private readonly confirmations: ProductConfirmationsService) {}

  @Get('foods')
  @ApiOkResponse({
    type: ConfirmableFoodListDto,
    description:
      'The foods that POST accepts and that at least one published dish uses at the revision POST would bind, most used first; the same for every account',
  })
  listFoods() {
    return this.confirmations.listConfirmableFoods()
  }

  @Get()
  @ApiOkResponse({ type: ProductConfirmationListDto })
  list(@CurrentAccount() accountId: string) {
    return this.confirmations.list(accountId)
  }

  @Post()
  @HttpCode(200)
  @ApiBody({ type: ConfirmProductDto })
  @ApiOkResponse({
    type: ProductConfirmationDto,
    description:
      'Records the label of one product for the food, for this account only; it replaces an earlier confirmation of the same food and starts the validity period again',
  })
  @ApiNotFoundResponse({ description: 'FOOD_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    description:
      'VALIDATION_FAILED, or FOOD_NOT_CONFIRMABLE when the allergen status of the food does not depend on the brand',
  })
  confirm(
    @CurrentAccount() accountId: string,
    @Body({ schema: confirmProductSchema }) request: ConfirmProductRequest,
  ) {
    return this.confirmations.confirm(accountId, request)
  }

  @Delete(':foodKey')
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Also when the food had no confirmation',
  })
  @ApiNotFoundResponse({ description: 'FOOD_NOT_FOUND for a malformed key' })
  async remove(
    @CurrentAccount() accountId: string,
    @FoodKey() foodKey: string,
  ) {
    await this.confirmations.remove(accountId, foodKey)
  }
}
