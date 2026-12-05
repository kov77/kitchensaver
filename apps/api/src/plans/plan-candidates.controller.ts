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
import {
  type ListCandidatesQuery,
  listCandidatesQuerySchema,
  PlanCandidatesDto,
  type SelectCandidateRequest,
  selectCandidateSchema,
} from './plan-candidates.dto.js'
import { PlanCandidatesService } from './plan-candidates.service.js'
import { PlanId } from './plan-id.param.js'
import { PlanDetailDto } from './plans.dto.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlanCandidatesController {
  constructor(private readonly candidates: PlanCandidatesService) {}

  @Get(':id/candidates')
  @ApiOkResponse({ type: PlanCandidatesDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    description: 'VALIDATION_FAILED or PLAN_SLOT_NOT_IN_PLAN',
  })
  list(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Query({ schema: listCandidatesQuerySchema }) query: ListCandidatesQuery,
  ) {
    return this.candidates.list(accountId, id, query)
  }

  @Post(':id/select-candidate')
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
    @Body({ schema: selectCandidateSchema }) body: SelectCandidateRequest,
  ) {
    return this.candidates.select(accountId, id, body)
  }
}
