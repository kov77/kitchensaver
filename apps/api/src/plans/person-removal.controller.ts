import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common'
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
import { PersonId } from '../people/person-id.param.js'
import {
  PersonRemovalPreviewDto,
  type RemovePersonRequest,
  removePersonSchema,
} from './person-removal.dto.js'
import { PersonRemovalService } from './person-removal.service.js'

@ApiTags('people')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
@ApiForbiddenResponse({ description: 'CONSENT_REQUIRED' })
@Controller('people')
export class PersonRemovalController {
  constructor(private readonly removal: PersonRemovalService) {}

  @Get(':id/removal-preview')
  @ApiOkResponse({ type: PersonRemovalPreviewDto })
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  preview(@CurrentAccount() accountId: string, @PersonId() id: string) {
    return this.removal.preview(accountId, id)
  }

  @Post(':id/remove')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The person is deleted' })
  @ApiNotFoundResponse({ description: 'PERSON_NOT_FOUND' })
  @ApiConflictResponse({
    description:
      'PERSON_REMOVAL_CHANGED with the new preview in details; nothing is changed',
  })
  @ApiUnprocessableEntityResponse({ description: 'VALIDATION_FAILED' })
  remove(
    @CurrentAccount() accountId: string,
    @PersonId() id: string,
    @Body({ schema: removePersonSchema }) body: RemovePersonRequest,
  ) {
    return this.removal.remove(accountId, id, body)
  }
}
