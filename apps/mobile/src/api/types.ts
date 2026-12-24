import type { components, paths } from './generated/schema'

type Schemas = components['schemas']

export type Me = Schemas['MeResponseDto']

export type RecordConsentsBody =
  paths['/api/v1/me/consents']['post']['requestBody']['content']['application/json']

export type PlanListFilter = NonNullable<
  NonNullable<paths['/api/v1/plans']['get']['parameters']['query']>['status']
>

export type PersonListItem = Schemas['PersonListItemDto']

export type PersonGoal = NonNullable<PersonListItem['goal']>

export type PlanReadinessReason =
  PersonListItem['planReadiness']['reasons'][number]

export type OnboardingBody =
  paths['/api/v1/people/onboarding']['post']['requestBody']['content']['application/json']

export type PersonDetail = Schemas['PersonDetailDto']

export type Allergy = Schemas['AllergyDto']

export type Exclusion = Schemas['ExclusionDto']

export type Preference = Schemas['PreferenceDto']

export type StoredBodyParameters = Schemas['BodyParametersDto']

export type CreatePlanBody =
  paths['/api/v1/plans']['post']['requestBody']['content']['application/json']

export type MealType = CreatePlanBody['mealTypes'][number]

export type PlanModes = NonNullable<CreatePlanBody['modes']>

export type QuickMinutes = NonNullable<PlanModes['maxCookingMinutes']>

export type PlanSummary = Schemas['PlanSummaryDto']

export type PlanDetail = Schemas['PlanDetailDto']

export type PlanStatus = PlanSummary['status']

export type PlanMeal = PlanDetail['meals'][number]

export type PlanParticipant = PlanDetail['participants'][number]

export type PlanMealPortion = PlanMeal['portions'][number]

export type ShoppingList = Schemas['PlanShoppingListDto']

export type ShoppingListItem = ShoppingList['items'][number]

export type ShoppingListMeal = ShoppingList['meals'][number]

export type FoodForm = ShoppingListItem['form']

export type ShoppingItemMark = NonNullable<ShoppingListItem['mark']>

export type ShoppingMarkState = ShoppingItemMark['state']

export type ShoppingDepartment = ShoppingListItem['department']

export type ShoppingManualItem = ShoppingList['manualItems'][number]

export type PutShoppingMarkBody =
  paths['/api/v1/plans/{id}/shopping-marks/{foodKey}/{form}']['put']['requestBody']['content']['application/json']

export type PutShoppingItemBody =
  paths['/api/v1/plans/{id}/shopping-items/{itemId}']['put']['requestBody']['content']['application/json']

export type PlanMenus = Schemas['PlanMenusDto']

export type MenuVariant = PlanMenus['variants'][number]

export type MenuSlot = MenuVariant['slots'][number]

export type FilledMenuSlot = Extract<MenuSlot, { status: 'FILLED' }>

export type UnfilledMenuSlot = Extract<MenuSlot, { status: 'UNFILLED' }>

export type MenuRecipe = PlanMenus['recipes'][number]

export type MenuPool = PlanMenus['pools'][number]

export type MenuExclusionReason = MenuPool['excluded'][number]['reason']

export type AllergenBadge = FilledMenuSlot['portions'][number]['badge']

export type CandidateWarningCode = FilledMenuSlot['warnings'][number]['code']

export type SelectMenuBody =
  paths['/api/v1/plans/{id}/select-menu']['post']['requestBody']['content']['application/json']

export type PlanMealDetail = Schemas['PlanMealDetailDto']

export type MealWarningCode = PlanMealDetail['review']['warnings'][number]

export type MealPortion = PlanMealDetail['portions'][number]

export type MealIngredient = PlanMealDetail['ingredients'][number]

export type MealStep = PlanMealDetail['steps'][number]

export type RecipeMarkValue = NonNullable<PlanMealDetail['recipeMark']>

export type RecipeMarkCard = Schemas['RecipeMarkDto']

export type ConfirmableFood = Schemas['ConfirmableFoodDto']

export type ProductConfirmation = Schemas['ProductConfirmationDto']

export type ConfirmProductBody =
  paths['/api/v1/product-confirmations']['post']['requestBody']['content']['application/json']

export type AllergenDeclaration = ConfirmProductBody['declarations'][number]

export type DeclarationStatus = AllergenDeclaration['status']

export type RequestTiming = {
  method: string
  schemaPath: string
  status: number | null
  totalMs: number
  tokenMs: number
  clientRequestId: string
}

export type PersonRemovalPreview = Schemas['PersonRemovalPreviewDto']

export type PlanCandidate = Schemas['CandidateDto']

export type RecipePreview = Schemas['RecipePreviewDto']

export type PreviewReplacementsBody =
  paths['/api/v1/plans/{id}/preview-replacements']['post']['requestBody']['content']['application/json']
