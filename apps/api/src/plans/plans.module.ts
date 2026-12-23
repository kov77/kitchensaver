import { Module } from '@nestjs/common'

import { CatalogModule } from '../catalog/catalog.module.js'
import { PeopleModule } from '../people/people.module.js'
import { ProductConfirmationsModule } from '../product-confirmations/product-confirmations.module.js'
import { RecipeMarksModule } from '../recipe-marks/recipe-marks.module.js'
import { PlanCandidatesController } from './plan-candidates.controller.js'
import { PlanCandidatesService } from './plan-candidates.service.js'
import { PlanMenusController } from './plan-menus.controller.js'
import { PlanMenusService } from './plan-menus.service.js'
import { PlanMealsController } from './plan-meals.controller.js'
import { PlanMealsService } from './plan-meals.service.js'
import { PersonRemovalController } from './person-removal.controller.js'
import { PersonRemovalService } from './person-removal.service.js'
import { PlanShoppingItemsService } from './plan-shopping-items.service.js'
import { PlanShoppingMarksService } from './plan-shopping-marks.service.js'
import { PlanShoppingController } from './plan-shopping.controller.js'
import { PlanShoppingService } from './plan-shopping.service.js'
import { PlansController } from './plans.controller.js'
import { PlansService } from './plans.service.js'
import { RecipePreviewController } from './recipe-preview.controller.js'
import { RecipePreviewService } from './recipe-preview.service.js'

@Module({
  imports: [
    CatalogModule,
    PeopleModule,
    ProductConfirmationsModule,
    RecipeMarksModule,
  ],
  controllers: [
    PlansController,
    PlanCandidatesController,
    PlanMenusController,
    PlanMealsController,
    PlanShoppingController,
    PersonRemovalController,
    RecipePreviewController,
  ],
  providers: [
    PlansService,
    PlanCandidatesService,
    PlanMenusService,
    PlanMealsService,
    PlanShoppingService,
    PlanShoppingMarksService,
    PlanShoppingItemsService,
    PersonRemovalService,
    RecipePreviewService,
  ],
})
export class PlansModule {}
