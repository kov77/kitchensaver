import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { loadRecipeRecords } from '../../src/catalog/recipe-dataset.js'
import {
  stepImageManifest,
  stepImageObjectKeyOf,
} from '../../src/catalog-images/step-images.js'
import type { RetiredReason } from '../../src/generated/prisma/client.js'
import { storeCatalogImage, TEST_IMAGE_BASE_URL } from '../support/catalog.js'
import { setup } from '../support/plan-api.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'

async function previewWorld() {
  const context = await setup()
  const { server, user, prisma } = context
  const recipe = await publishPlanningRecipe(prisma, {
    servings: { base: 2, min: 1, max: 6 },
    steps: ['Rinse the rice.', 'Simmer for 20 minutes.'],
    ingredients: [
      {
        name: `rice ${randomUUID()}`,
        grams: 150,
        displayAmount: 0.75,
        displayUnit: 'cup',
      },
      {
        name: `chicken ${randomUUID()}`,
        grams: 200,
        required: false,
        safeTemperatureF: 165,
      },
    ],
  })
  const preview = (
    recipeVersionId: string,
    authorization = user.authorization,
  ) =>
    request(server)
      .get(`/api/v1/recipes/${recipeVersionId}`)
      .set('Authorization', authorization)
  return { ...context, recipe, preview }
}

describe('GET /recipes/:recipeVersionId', () => {
  test('shows a published recipe as written with its ingredients and steps', async () => {
    const { recipe, preview } = await previewWorld()

    const response = await preview(recipe.id)

    expect(response.status).toBe(200)
    expect(response.body.recipe).toMatchObject({
      recipeVersionId: recipe.id,
      title: recipe.title,
      status: 'PUBLISHED',
      servings: 2,
    })
    expect(
      response.body.ingredients.map(
        ({
          totalGrams,
          displayAmount,
          displayUnit,
          required,
          safety,
        }: {
          totalGrams: number
          displayAmount: number | null
          displayUnit: string | null
          required: boolean
          safety: { minInternalTempF: number } | null
        }) => [
          totalGrams,
          displayAmount,
          displayUnit,
          required,
          safety?.minInternalTempF ?? null,
        ],
      ),
    ).toEqual([
      [150, 0.75, 'cup', true, null],
      [200, null, null, false, 165],
    ])
    expect(
      response.body.steps.map(({ n, text }: { n: number; text: string }) => [
        n,
        text,
      ]),
    ).toEqual([
      [1, 'Rinse the rice.'],
      [2, 'Simmer for 20 minutes.'],
    ])
  })

  test('shows the reviewed step photo, the dish photo on the serving step and nothing on an unknown step', async () => {
    const { steps, images } = stepImageManifest
    const dishStep = steps.find(({ kind }) => kind === 'RECIPE_DISH')
    const imageStep = steps.find(
      (binding) =>
        binding.kind === 'IMAGE' && binding.recipe === dishStep?.recipe,
    )
    const image =
      imageStep?.kind === 'IMAGE'
        ? images.find(({ key }) => key === imageStep.image)
        : undefined
    const record = loadRecipeRecords(
      new URL('../../../../data/recipes/', import.meta.url).pathname,
    ).find(({ slug }) => slug === dishStep?.recipe)
    const textOf = (stepId: string | undefined) =>
      record?.steps.find(({ id }) => id === stepId)?.text.en
    const imageText = textOf(imageStep?.step)
    const dishText = textOf(dishStep?.step)
    if (!dishStep || !imageStep || !image || !imageText || !dishText) {
      throw new Error('The manifest has no recipe with a step and a dish photo')
    }
    const { server, user, prisma } = await setup()
    const recipe = await publishPlanningRecipe(prisma, {
      slug: dishStep.recipe,
      version: dishStep.version,
      steps: [
        { localId: imageStep.step, text: imageText },
        { localId: dishStep.step, text: dishText },
        { localId: 'another-step', text: imageText },
      ],
      ingredients: [{ name: `cod ${randomUUID()}` }],
    })
    const dishImage = await storeCatalogImage(prisma, {
      recipeVersionId: recipe.id,
    })

    const response = await request(server)
      .get(`/api/v1/recipes/${recipe.id}`)
      .set('Authorization', user.authorization)

    expect(response.status).toBe(200)
    expect(
      response.body.steps.map(({ images }: { images: unknown[] }) => images),
    ).toEqual([
      [
        {
          url: `${TEST_IMAGE_BASE_URL}/${stepImageObjectKeyOf(image)}`,
          width: image.width,
          height: image.height,
        },
      ],
      [dishImage],
      [],
    ])
  })

  test('shows the same recipe to every account', async () => {
    const { recipe, preview, otherUser } = await previewWorld()

    const response = await preview(recipe.id, otherUser.authorization)

    expect(response.status).toBe(200)
    expect(response.body.recipe.recipeVersionId).toBe(recipe.id)
  })

  test.each<RetiredReason>(['SUPERSEDED', 'SAFETY_DEFECT'])(
    'hides a version retired as %s',
    async (retiredReason) => {
      const { recipe, preview, prisma } = await previewWorld()
      await prisma.recipeVersion.update({
        where: { id: recipe.id },
        data: { status: 'RETIRED', retiredAt: new Date(), retiredReason },
      })

      const response = await preview(recipe.id)

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('RECIPE_NOT_FOUND')
    },
  )

  test('answers 404 for an unknown or malformed id and 401 without a token', async () => {
    const { server, preview } = await previewWorld()

    const unknown = await preview(randomUUID())
    const malformed = await preview('not-a-uuid')
    const anonymous = await request(server).get(
      `/api/v1/recipes/${randomUUID()}`,
    )

    expect([unknown.status, malformed.status, anonymous.status]).toEqual([
      404, 404, 401,
    ])
    expect([unknown.body.code, malformed.body.code]).toEqual([
      'RECIPE_NOT_FOUND',
      'RECIPE_NOT_FOUND',
    ])
  })
})
