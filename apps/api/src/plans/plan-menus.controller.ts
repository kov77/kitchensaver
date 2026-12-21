import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { StrictRateLimit } from '../rate-limit/strict-rate-limit.decorator.js'
import { PlanId } from './plan-id.param.js'
import {
  type ListMenusQuery,
  listMenusQuerySchema,
  PlanMenusDto,
  PlanReplacementsDto,
  type PreviewReplacementsRequest,
  previewReplacementsSchema,
  type SelectMenuRequest,
  selectMenuSchema,
} from './plan-menus.dto.js'
import { PlanMenusService } from './plan-menus.service.js'
import { PlanDetailDto } from './plans.dto.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlanMenusController {
  constructor(private readonly menus: PlanMenusService) {}

  @Get(':id/menus')
  @StrictRateLimit()
  @ApiOkResponse({ type: PlanMenusDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiConflictResponse({ description: 'PLAN_ARCHIVED' })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  list(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Query({ schema: listMenusQuerySchema }) query: ListMenusQuery,
  ) {
    return this.menus.list(accountId, id, query)
  }

  @Post(':id/select-menu')
  @HttpCode(200)
  @ApiOkResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiConflictResponse({
    description: 'PLAN_REVISION_CONFLICT or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'VALIDATION_FAILED, PLAN_SLOT_NOT_IN_PLAN or PLAN_CANDIDATE_NOT_AVAILABLE',
  })
  select(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Body({ schema: selectMenuSchema }) body: SelectMenuRequest,
  ) {
    return this.menus.select(accountId, id, body)
  }

  @Post(':id/preview-replacements')
  @HttpCode(200)
  @StrictRateLimit()
  @ApiOkResponse({ type: PlanReplacementsDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiConflictResponse({
    description: 'PLAN_REVISION_CONFLICT or PLAN_ARCHIVED',
  })
  @ApiUnprocessableEntityResponse({
    description: 'VALIDATION_FAILED or PLAN_SLOT_NOT_IN_PLAN',
  })
  previewReplacements(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Body({ schema: previewReplacementsSchema })
    body: PreviewReplacementsRequest,
  ) {
    return this.menus.previewReplacements(accountId, id, body)
  }
}
