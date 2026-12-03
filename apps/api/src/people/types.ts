import type {
  AllergyStatus,
  NutritionGoal,
  PersonAllergy,
  PersonBodyParameters,
  PersonExclusion,
  PersonFoodPreference,
} from '../generated/prisma/client.js'
import type { PlanReadiness } from './plan-readiness.js'

export interface PersonForPlanning {
  id: string
  name: string
  age: number
  isArchived: boolean
  readiness: PlanReadiness
  goal: NutritionGoal | null
  bodyParameters: PersonBodyParameters | null
  allergyStatus: AllergyStatus | null
  allergies: PersonAllergy[]
  exclusions: PersonExclusion[]
  preferences: PersonFoodPreference[]
}
