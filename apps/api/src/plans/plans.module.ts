import { Module } from '@nestjs/common'

import { PeopleModule } from '../people/people.module.js'
import { PlansController } from './plans.controller.js'
import { PlansService } from './plans.service.js'

@Module({
  imports: [PeopleModule],
  controllers: [PlansController],
  providers: [PlansService],
})
export class PlansModule {}
