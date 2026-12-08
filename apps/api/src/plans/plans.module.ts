import { Module } from '@nestjs/common'

import { CatalogModule } from '../catalog/catalog.module.js'
import { PeopleModule } from '../people/people.module.js'
import { RecipeMarksModule } from '../recipe-marks/recipe-marks.module.js'
import { PlanCandidatesController } from './plan-candidates.controller.js'
import { PlanCandidatesService } from './plan-candidates.service.js'
import { PlanMealsController } from './plan-meals.controller.js'
import { PlanMealsService } from './plan-meals.service.js'
import { PlansController } from './plans.controller.js'
import { PlansService } from './plans.service.js'

@Module({
  imports: [CatalogModule, PeopleModule, RecipeMarksModule],
  controllers: [PlansController, PlanCandidatesController, PlanMealsController],
  providers: [PlansService, PlanCandidatesService, PlanMealsService],
})
export class PlansModule {}
