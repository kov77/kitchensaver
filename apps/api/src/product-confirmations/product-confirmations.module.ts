import { Module } from '@nestjs/common'

import { PeopleModule } from '../people/people.module.js'
import { ProductConfirmationsController } from './product-confirmations.controller.js'
import { ProductConfirmationsService } from './product-confirmations.service.js'

@Module({
  imports: [PeopleModule],
  controllers: [ProductConfirmationsController],
  providers: [ProductConfirmationsService],
  exports: [ProductConfirmationsService],
})
export class ProductConfirmationsModule {}
