import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger'

import { CurrentAccount } from '../auth/current-account.decorator.js'
import {
  type CreatePersonRequest,
  createPersonSchema,
  PersonDetailDto,
  PersonListItemDto,
  type UpdatePersonRequest,
  updatePersonSchema,
} from './people.dto.js'
import { PeopleService } from './people.service.js'
import { PersonId } from './person-id.param.js'

@ApiTags('people')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get()
  @ApiOkResponse({ type: PersonListItemDto, isArray: true })
  list(@CurrentAccount() accountId: string) {
    return this.people.list(accountId)
  }

  @Post()
  @ApiCreatedResponse({ type: PersonDetailDto })
  @ApiUnprocessableEntityResponse({
    description: 'PERSON_AGE_NOT_SUPPORTED or VALIDATION_FAILED',
  })
  @ApiConflictResponse({
    description: 'PROFILE_LIMIT_REACHED',
  })
  create(
    @CurrentAccount() accountId: string,
    @Body({ schema: createPersonSchema }) body: CreatePersonRequest,
  ) {
    return this.people.create(accountId, body)
  }

  @Get(':id')
  @ApiOkResponse({ type: PersonDetailDto })
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  get(@CurrentAccount() accountId: string, @PersonId() id: string) {
    return this.people.get(accountId, id)
  }

  @Patch(':id')
  @ApiOkResponse({ type: PersonDetailDto })
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    description: 'PERSON_AGE_NOT_SUPPORTED or VALIDATION_FAILED',
  })
  update(
    @CurrentAccount() accountId: string,
    @PersonId() id: string,
    @Body({ schema: updatePersonSchema }) body: UpdatePersonRequest,
  ) {
    return this.people.update(accountId, id, body)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  @ApiConflictResponse({
    description:
      'PERSON_IN_ACTIVE_PLANS, details.planIds lists the plans of the person',
  })
  async remove(@CurrentAccount() accountId: string, @PersonId() id: string) {
    await this.people.remove(accountId, id)
  }
}
