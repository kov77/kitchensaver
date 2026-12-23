import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { createOpenApiDocument } from '../src/openapi/swagger.js'
import { createTestApp } from './support/test-app.js'

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const
const UNSUPPORTED_METHODS = ['head', 'options', 'trace'] as const
const TEST_SUPPORT_OPERATION = /^(Strict)?ProbeController_/
const ANY_ID = '00000000-0000-4000-8000-000000000000'

type RouteAccess =
  | { access: 'public' }
  | { access: 'stateless'; reason: string }
  | { access: 'tenant'; file: string; title: string }

const PUBLIC: RouteAccess = { access: 'public' }

function tenant(file: string, title: string): RouteAccess {
  return { access: 'tenant', file, title }
}

const ME = tenant(
  'db/me.db.test.ts',
  'gives different users different accounts',
)
const CONSENTS = tenant(
  'db/consent.db.test.ts',
  'does not apply one account consents to another account',
)
const PEOPLE_LIST = tenant(
  'db/people.db.test.ts',
  'does not list profiles of another account',
)
const PEOPLE_CREATE = tenant(
  'db/people.db.test.ts',
  'does not mix the limits of two accounts',
)
const PERSON = tenant(
  'db/people.db.test.ts',
  'hides a profile of another account on every route',
)
const GOAL = tenant(
  'db/nutrition-goals.db.test.ts',
  'hides a goal of another account on every route',
)
const BODY_PARAMETERS = tenant(
  'db/nutrition-goals.db.test.ts',
  'is hidden from another account on every route',
)
const GOAL_PREVIEW: RouteAccess = {
  access: 'stateless',
  reason: 'computes an estimate from the request body, no stored data is read',
}
const PERSON_REMOVAL = tenant(
  'db/person-removal.db.test.ts',
  'answers 404 for a person of another account and 401 without a token',
)
const ALLERGY_BATCH = tenant(
  'db/restrictions.db.test.ts',
  'answers 404 for a person of another account and 401 without a token',
)
const RESTRICTION = tenant(
  'db/restrictions.db.test.ts',
  'another account gets 404 for the profile on every route',
)
const ALLERGY_STATUS = tenant(
  'db/allergy-status.db.test.ts',
  'hides the profile of another account',
)
const RECIPE_PREVIEW: RouteAccess = {
  access: 'stateless',
  reason: 'reads published catalog recipes only, no data of an account',
}
const PLAN_CREATE = tenant(
  'db/plans.db.test.ts',
  'answers 404 for a person of another account and creates nothing',
)
const PLAN_LIST = tenant(
  'db/plans.db.test.ts',
  'lists only the plans of the caller and shows nothing of another account',
)
const PLAN = tenant(
  'db/plans.db.test.ts',
  'answers 404 for the plan of another account on every route',
)
const PLAN_PREVIEW_REPLACEMENTS = tenant(
  'db/plan-menus.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token when replacements are previewed',
)
const PLAN_CANDIDATES = tenant(
  'db/plan-candidates.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token',
)
const PLAN_SELECT_CANDIDATE = tenant(
  'db/plan-candidates.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token when a candidate is selected',
)
const PLAN_MENUS = tenant(
  'db/plan-menus.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token',
)
const PLAN_SELECT_MENU = tenant(
  'db/plan-menus.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token when a menu is selected',
)
const PLAN_SHOPPING_LIST = tenant(
  'db/plan-shopping-list.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token',
)
const SHOPPING_MARKS = tenant(
  'db/plan-shopping-marks.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token',
)
const SHOPPING_ITEMS = tenant(
  'db/plan-shopping-items.db.test.ts',
  'answers 404 for the plan of another account and 401 without a token',
)
const PLAN_MEAL = tenant(
  'db/plan-meal-detail.db.test.ts',
  'keeps accounts apart: another account gets 404 for the plan and the meal',
)
const FAVORITE_IDS = tenant(
  'db/recipe-marks.db.test.ts',
  'lists the favorite recipe ids of the account only, oldest first',
)
const DISLIKED_IDS = tenant(
  'db/recipe-marks.db.test.ts',
  'lists the Not For Me recipe ids of the account only, oldest first',
)
const RECIPE_MARKS = tenant(
  'db/recipe-marks.db.test.ts',
  'keeps the lists of accounts apart',
)
const PRODUCT_CONFIRMATIONS = tenant(
  'db/product-confirmations.db.test.ts',
  'keeps the confirmations of accounts apart',
)
const CONFIRMABLE_FOODS: RouteAccess = {
  access: 'stateless',
  reason: 'lists the shared catalog, the same for every account',
}
const ONBOARDING = tenant(
  'db/onboarding.db.test.ts',
  'another account with the same key gets its own profile',
)

const ROUTE_ACCESS: Record<string, RouteAccess> = {
  'GET /health': PUBLIC,
  'GET /api/v1/me': ME,
  'POST /api/v1/me/consents': CONSENTS,
  'POST /api/v1/people/onboarding': ONBOARDING,
  'GET /api/v1/people': PEOPLE_LIST,
  'POST /api/v1/people': PEOPLE_CREATE,
  'GET /api/v1/people/{id}': PERSON,
  'PATCH /api/v1/people/{id}': PERSON,
  'DELETE /api/v1/people/{id}': PERSON,
  'GET /api/v1/people/{id}/goal': GOAL,
  'PUT /api/v1/people/{id}/goal': GOAL,
  'POST /api/v1/people/{id}/goals/estimate': GOAL,
  'POST /api/v1/people/goals/estimate': GOAL_PREVIEW,
  'GET /api/v1/people/{id}/body-parameters': BODY_PARAMETERS,
  'PUT /api/v1/people/{id}/body-parameters': BODY_PARAMETERS,
  'DELETE /api/v1/people/{id}/body-parameters': BODY_PARAMETERS,
  'PUT /api/v1/people/{id}/allergy-status': ALLERGY_STATUS,
  'GET /api/v1/people/{id}/allergies': RESTRICTION,
  'POST /api/v1/people/{id}/allergies': RESTRICTION,
  'POST /api/v1/people/{id}/allergies/batch': ALLERGY_BATCH,
  'GET /api/v1/people/{id}/removal-preview': PERSON_REMOVAL,
  'POST /api/v1/people/{id}/remove': PERSON_REMOVAL,
  'PATCH /api/v1/people/{id}/allergies/{allergyId}': RESTRICTION,
  'DELETE /api/v1/people/{id}/allergies/{allergyId}': RESTRICTION,
  'GET /api/v1/people/{id}/exclusions': RESTRICTION,
  'POST /api/v1/people/{id}/exclusions': RESTRICTION,
  'DELETE /api/v1/people/{id}/exclusions/{exclusionId}': RESTRICTION,
  'GET /api/v1/people/{id}/preferences': RESTRICTION,
  'POST /api/v1/people/{id}/preferences': RESTRICTION,
  'PATCH /api/v1/people/{id}/preferences/{preferenceId}': RESTRICTION,
  'DELETE /api/v1/people/{id}/preferences/{preferenceId}': RESTRICTION,
  'POST /api/v1/plans': PLAN_CREATE,
  'GET /api/v1/plans': PLAN_LIST,
  'GET /api/v1/plans/{id}': PLAN,
  'PATCH /api/v1/plans/{id}': PLAN,
  'DELETE /api/v1/plans/{id}': PLAN,
  'GET /api/v1/plans/{id}/candidates': PLAN_CANDIDATES,
  'POST /api/v1/plans/{id}/select-candidate': PLAN_SELECT_CANDIDATE,
  'GET /api/v1/plans/{id}/menus': PLAN_MENUS,
  'POST /api/v1/plans/{id}/select-menu': PLAN_SELECT_MENU,
  'POST /api/v1/plans/{id}/preview-replacements': PLAN_PREVIEW_REPLACEMENTS,
  'GET /api/v1/plans/{id}/shopping-list': PLAN_SHOPPING_LIST,
  'PUT /api/v1/plans/{id}/shopping-marks/{foodKey}/{form}': SHOPPING_MARKS,
  'DELETE /api/v1/plans/{id}/shopping-marks/{foodKey}/{form}': SHOPPING_MARKS,
  'PUT /api/v1/plans/{id}/shopping-items/{itemId}': SHOPPING_ITEMS,
  'DELETE /api/v1/plans/{id}/shopping-items/{itemId}': SHOPPING_ITEMS,
  'GET /api/v1/plans/{id}/meals/{mealId}': PLAN_MEAL,
  'GET /api/v1/favorites': RECIPE_MARKS,
  'GET /api/v1/favorites/ids': FAVORITE_IDS,
  'POST /api/v1/favorites': RECIPE_MARKS,
  'DELETE /api/v1/favorites/{recipeId}': RECIPE_MARKS,
  'GET /api/v1/disliked-recipes': RECIPE_MARKS,
  'GET /api/v1/disliked-recipes/ids': DISLIKED_IDS,
  'POST /api/v1/disliked-recipes': RECIPE_MARKS,
  'DELETE /api/v1/disliked-recipes/{recipeId}': RECIPE_MARKS,
  'GET /api/v1/product-confirmations': PRODUCT_CONFIRMATIONS,
  'GET /api/v1/product-confirmations/foods': CONFIRMABLE_FOODS,
  'POST /api/v1/product-confirmations': PRODUCT_CONFIRMATIONS,
  'DELETE /api/v1/product-confirmations/{foodKey}': PRODUCT_CONFIRMATIONS,
  'GET /api/v1/recipes/{recipeVersionId}': RECIPE_PREVIEW,
}

async function documentedOperations() {
  const app = await createTestApp('development')
  const { paths } = createOpenApiDocument(app)
  const operations = Object.entries(paths).flatMap(([path, pathItem]) =>
    HTTP_METHODS.flatMap((method) => {
      const operation = pathItem[method]
      if (!operation) return []
      if (TEST_SUPPORT_OPERATION.test(operation.operationId ?? '')) return []
      return [
        {
          key: `${method.toUpperCase()} ${path}`,
          method,
          path,
          isDocumentedAsProtected: (operation.security ?? []).length > 0,
        },
      ]
    }),
  )
  const unsupported = Object.entries(paths).flatMap(([path, pathItem]) =>
    UNSUPPORTED_METHODS.filter((method) => pathItem[method]).map(
      (method) => `${method.toUpperCase()} ${path}`,
    ),
  )
  return { app, operations, unsupported }
}

function declaresTest(file: string, title: string) {
  const location = fileURLToPath(new URL(file, import.meta.url))
  if (!existsSync(location)) return false
  const escapedTitle = title.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
  const declaration = new RegExp(`\\b(?:test|it)\\(\\s*'${escapedTitle}'`)
  return declaration.test(readFileSync(location, 'utf8'))
}

describe('route inventory', () => {
  test('registers every documented operation', async () => {
    const { operations } = await documentedOperations()

    const unregistered = operations
      .map(({ key }) => key)
      .filter((key) => !(key in ROUTE_ACCESS))

    expect(unregistered).toEqual([])
  })

  test('documents only the HTTP methods that it can check', async () => {
    const { unsupported } = await documentedOperations()

    expect(unsupported).toEqual([])
  })

  test('registers no operation that does not exist', async () => {
    const { operations } = await documentedOperations()
    const documented = new Set(operations.map(({ key }) => key))

    const stale = Object.keys(ROUTE_ACCESS).filter(
      (key) => !documented.has(key),
    )

    expect(stale).toEqual([])
  })

  test('documents bearer security on every route that is not public', async () => {
    const { operations } = await documentedOperations()

    const mismatched = operations
      .filter(
        ({ key, isDocumentedAsProtected }) =>
          isDocumentedAsProtected !== (ROUTE_ACCESS[key]?.access !== 'public'),
      )
      .map(({ key }) => key)

    expect(mismatched).toEqual([])
  })

  test('answers 401 to an anonymous request on every route that is not public', async () => {
    const { app, operations } = await documentedOperations()

    const unexpected: string[] = []
    for (const { key, method, path } of operations) {
      const { status } = await request(app.getHttpServer())[method](
        path.replaceAll(/\{[^}]+\}/g, ANY_ID),
      )
      const expectedStatus = ROUTE_ACCESS[key]?.access === 'public' ? 200 : 401
      if (status !== expectedStatus) unexpected.push(`${key} ${status}`)
    }

    expect(unexpected).toEqual([])
  })

  test('points every tenant-bound route at an existing two-account test', () => {
    const missing = Object.entries(ROUTE_ACCESS).flatMap(([key, route]) => {
      if (route.access !== 'tenant') return []
      return declaresTest(route.file, route.title)
        ? []
        : [`${key}: ${route.file} "${route.title}"`]
    })

    expect(missing).toEqual([])
  })
})
