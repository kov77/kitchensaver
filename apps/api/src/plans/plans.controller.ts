import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import { IdempotencyKey } from '../common/idempotency-key.decorator.js'
import { PlanId } from './plan-id.param.js'
import {
  type CreatePlanRequest,
  createPlanSchema,
  type DiscardPlanRequest,
  discardPlanSchema,
  type ListPlansQuery,
  listPlansQuerySchema,
  PlanDetailDto,
  PlanListDto,
  type UpdatePlanRequest,
  updatePlanSchema,
} from './plans.dto.js'
import { PlansService } from './plans.service.js'

@ApiTags('plans')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      '16-64 characters (letters, digits, - and _), one key per attempt to create a plan; a repeat within 24 hours returns the first plan as it is now',
  })
  @ApiCreatedResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  @ApiConflictResponse({ description: 'IDEMPOTENCY_KEY_REUSED' })
  @ApiUnprocessableEntityResponse({
    description:
      'IDEMPOTENCY_KEY_INVALID, VALIDATION_FAILED, PERSON_NOT_READY, PERSON_ARCHIVED, PLAN_HAS_NO_PORTIONS, PLAN_MODE_REQUIRES_PARTICIPANTS, GOAL_KCAL_OUT_OF_RANGE or GOAL_KCAL_BELOW_MINIMUM',
  })
  create(
    @CurrentAccount() accountId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body({ schema: createPlanSchema }) body: CreatePlanRequest,
  ) {
    return this.plans.create(accountId, idempotencyKey, body)
  }

  @Get()
  @ApiOkResponse({ type: PlanListDto })
  list(
    @CurrentAccount() accountId: string,
    @Query({ schema: listPlansQuerySchema }) query: ListPlansQuery,
  ) {
    return this.plans.list(accountId, query)
  }

  @Get(':id')
  @ApiOkResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  get(@CurrentAccount() accountId: string, @PlanId() id: string) {
    return this.plans.get(accountId, id)
  }

  @Patch(':id')
  @ApiOkResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND or PERSON_NOT_FOUND' })
  @ApiConflictResponse({
    description:
      'PLAN_REVISION_CONFLICT, PLAN_ARCHIVED or PLAN_STATUS_TRANSITION_INVALID',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'VALIDATION_FAILED, a participant rule (PLAN_PARTICIPANT_*, PERSON_NOT_READY, PERSON_ARCHIVED), a composition rule or a calorie rule',
  })
  update(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Body({ schema: updatePlanSchema }) body: UpdatePlanRequest,
  ) {
    return this.plans.update(accountId, id, body)
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOkResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  archive(@CurrentAccount() accountId: string, @PlanId() id: string) {
    return this.plans.archive(accountId, id)
  }

  @Post(':id/discard')
  @HttpCode(200)
  @ApiOkResponse({ type: PlanDetailDto })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiConflictResponse({
    description: 'PLAN_NOT_DRAFT or PLAN_REVISION_CONFLICT',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  discard(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Body({ schema: discardPlanSchema }) body: DiscardPlanRequest,
  ) {
    return this.plans.discard(accountId, id, body)
  }
}
