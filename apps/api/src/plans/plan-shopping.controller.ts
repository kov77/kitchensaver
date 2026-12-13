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
import { PlanShoppingListDto } from './plan-shopping.dto.js'
import { PlanShoppingService } from './plan-shopping.service.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlanShoppingController {
  constructor(private readonly shopping: PlanShoppingService) {}

  @Get(':id/shopping-list')
  @ApiOkResponse({ type: PlanShoppingListDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  get(@CurrentAccount() accountId: string, @PlanId() id: string) {
    return this.shopping.get(accountId, id)
  }
}
