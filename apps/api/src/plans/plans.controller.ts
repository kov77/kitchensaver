import {
  Body,
  Controller,
  Delete,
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
  ApiNoContentResponse,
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
  type DeletePlanQuery,
  deletePlanQuerySchema,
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

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Deleted for good with its meals, portions and shopping list',
  })
  @ApiNotFoundResponse({ description: 'PLAN_NOT_FOUND' })
  @ApiConflictResponse({
    description: 'PLAN_REVISION_CONFLICT with the current revision',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  async remove(
    @CurrentAccount() accountId: string,
    @PlanId() id: string,
    @Query({ schema: deletePlanQuerySchema }) query: DeletePlanQuery,
  ) {
    await this.plans.remove(accountId, id, query)
  }
}
