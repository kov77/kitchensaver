import { Controller, Get } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { PlanId } from './plan-id.param.js'
import { PlanMealDetailDto } from './plan-meal-detail.dto.js'
import { PlanMealId } from './plan-meal-id.param.js'
import { PlanMealsService } from './plan-meals.service.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlanMealsController {
  constructor(private readonly meals: PlanMealsService) {}

  @Get(':id/meals/:mealId')
  @ApiOkResponse({ type: PlanMealDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND or PLAN_MEAL_NOT_FOUND' })
  get(
    @CurrentAccount() accountId: string,
    @PlanId() planId: string,
    @PlanMealId() mealId: string,
  ) {
    return this.meals.get(accountId, planId, mealId)
  }
}
