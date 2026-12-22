import type { FoodState } from '@kitchensaver/nutrition'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Put,
  Query,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { FoodFormParam } from '../catalog/food-form.param.js'
import { FoodKey } from '../catalog/food-key.param.js'
import { PlanId } from './plan-id.param.js'
import {
  type DeleteShoppingMarkQuery,
  deleteShoppingMarkQuerySchema,
  type PutShoppingMarkRequest,
  putShoppingMarkSchema,
  ShoppingMarkDto,
} from './plan-shopping-marks.dto.js'
import {
  type DeleteShoppingItemQuery,
  deleteShoppingItemQuerySchema,
  type PutShoppingItemRequest,
  putShoppingItemSchema,
  ShoppingManualItemDto,
} from './plan-shopping-items.dto.js'
import { PlanShoppingItemsService } from './plan-shopping-items.service.js'
import { PlanShoppingMarksService } from './plan-shopping-marks.service.js'
import { ShoppingItemId } from './shopping-item-id.param.js'
import { PlanShoppingListDto } from './plan-shopping.dto.js'
import { PlanShoppingService } from './plan-shopping.service.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlanShoppingController {
  constructor(
    private readonly shopping: PlanShoppingService,
    private readonly marks: PlanShoppingMarksService,
    private readonly items: PlanShoppingItemsService,
  ) {}

  @Get(':id/shopping-list')
  @ApiOkResponse({ type: PlanShoppingListDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  get(@CurrentAccount() accountId: string, @PlanId() id: string) {
    return this.shopping.get(accountId, id)
  }

  @Put(':id/shopping-marks/:foodKey/:form')
  @ApiOkResponse({ type: ShoppingMarkDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND or FOOD_NOT_FOUND' })
  @ApiConflictResponse({
    description:
      'SHOPPING_MARK_CONFLICT with the current mark (or null) in the details, or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  putMark(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @FoodKey() foodKey: string,
    @FoodFormParam() form: FoodState,
    @Body({ schema: putShoppingMarkSchema }) body: PutShoppingMarkRequest,
  ) {
    return this.marks.put(accountId, { planId: id, foodKey, form }, body)
  }

  @Delete(':id/shopping-marks/:foodKey/:form')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed, or there was no mark' })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND or FOOD_NOT_FOUND' })
  @ApiConflictResponse({
    description:
      'SHOPPING_MARK_CONFLICT with the current mark in the details, or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  async removeMark(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @FoodKey() foodKey: string,
    @FoodFormParam() form: FoodState,
    @Query({ schema: deleteShoppingMarkQuerySchema })
    query: DeleteShoppingMarkQuery,
  ) {
    await this.marks.remove(accountId, { planId: id, foodKey, form }, query)
  }

  @Put(':id/shopping-items/:itemId')
  @ApiOkResponse({ type: ShoppingManualItemDto })
  @ApiNotFoundResponse({
    description:
      'PLAN_NOT_FOUND, or SHOPPING_ITEM_NOT_FOUND for a malformed id',
  })
  @ApiConflictResponse({
    description:
      'SHOPPING_ITEM_CONFLICT with the current item (or null) in the details, SHOPPING_ITEM_LIMIT_REACHED or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  putItem(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @ShoppingItemId() itemId: string,
    @Body({ schema: putShoppingItemSchema }) body: PutShoppingItemRequest,
  ) {
    return this.items.put(accountId, { planId: id, itemId }, body)
  }

  @Delete(':id/shopping-items/:itemId')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed, or there was no such item' })
  @ApiNotFoundResponse({
    description:
      'PLAN_NOT_FOUND, or SHOPPING_ITEM_NOT_FOUND for a malformed id',
  })
  @ApiConflictResponse({
    description:
      'SHOPPING_ITEM_CONFLICT with the current item in the details, or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  async removeItem(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @ShoppingItemId() itemId: string,
    @Query({ schema: deleteShoppingItemQuerySchema })
    query: DeleteShoppingItemQuery,
  ) {
    await this.items.remove(accountId, { planId: id, itemId }, query)
  }
}
