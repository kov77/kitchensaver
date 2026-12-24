import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { describe, expect, it, test } from 'vitest'
import * as zod from 'zod'

import { loadRecipeRecords } from '../catalog/recipe-dataset.js'
import {
  stepImageManifest,
  stepImageObjectKeyOf,
  stepImagesOf,
} from './step-images.js'

const BASE_URL = 'https://images.example.test'

const DISH_IMAGE = {
  objectKey: 'catalog/v1/recipes/soup/2/abc-288.webp',
  width: 288,
  height: 288,
}

const recipes = new Map(
  loadRecipeRecords(
    new URL('../../../../data/recipes/', import.meta.url).pathname,
  ).map((recipe) => [recipe.slug, recipe]),
)

const review = zod
  .object({
    rejected: zod.array(
      zod.object({
        recipe: zod.string(),
        step: zod.string(),
        technique: zod.string(),
      }),
    ),
  })
  .parse(
    JSON.parse(
      readFileSync(
        new URL('../../../../data/step-images/review.json', import.meta.url),
        'utf8',
      ),
    ),
  )

const { images, steps } = stepImageManifest

type StepBinding = (typeof steps)[number]

type ImageBinding = Extract<StepBinding, { kind: 'IMAGE' }>

const imageBindings = steps.filter(
  (binding): binding is ImageBinding => binding.kind === 'IMAGE',
)

function sha256Of(text: string) {
  return createHash('sha256').update(text).digest('hex')
}

function recipeStepOf(slug: string, stepId: string) {
  const recipe = recipes.get(slug)
  const step = recipe?.steps.find(({ id }) => id === stepId)
  if (!recipe || !step) throw new Error(`No step ${slug}/${stepId}`)
  return { recipe, step }
}

function stepTextOf({ recipe, version, step }: StepBinding) {
  return {
    slug: recipe,
    version,
    localId: step,
    text: recipeStepOf(recipe, step).step.text.en,
  }
}

function otherRecipeWithImage({ image, recipe }: ImageBinding) {
  return imageBindings.find(
    (binding) => binding.image === image && binding.recipe !== recipe,
  )
}

describe('the step picture manifest', () => {
  it('gives every step of every committed recipe exactly one picture', () => {
    const planned = steps.map(({ recipe, step }) => `${recipe}/${step}`)
    const catalog = [...recipes.values()].flatMap(({ slug, steps: all }) =>
      all.map(({ id }) => `${slug}/${id}`),
    )

    expect(new Set(planned).size).toBe(planned.length)
    expect([...planned].sort()).toEqual([...catalog].sort())
  })

  test.each(
    steps.map((binding) => [`${binding.recipe}/${binding.step}`, binding]),
  )('%s matches the recipe version and the exact step text', (_, binding) => {
    const { recipe, step } = recipeStepOf(binding.recipe, binding.step)

    expect(recipe.version).toBe(binding.version)
    expect(sha256Of(step.text.en)).toBe(binding.textSha256)
  })

  it('stores every picture once under its own content hash', () => {
    expect(new Set(images.map(({ key }) => key)).size).toBe(images.length)
    expect(new Set(images.map(({ sha256 }) => sha256)).size).toBe(images.length)
    expect(
      images.every(
        (image) =>
          stepImageObjectKeyOf(image) ===
          `catalog/v1/techniques/${image.key}/${image.sha256}-${image.width}.webp`,
      ),
    ).toBe(true)
  })

  it('keeps the 4:3 shape of the photos', () => {
    expect(images.every(({ width, height }) => width * 3 === height * 4)).toBe(
      true,
    )
  })

  it('never binds a candidate that the review rejected', () => {
    const bound = new Set(
      imageBindings.map(
        ({ recipe, step, image }) => `${recipe}/${step}/${image}`,
      ),
    )

    expect(
      review.rejected.filter(({ recipe, step, technique }) =>
        bound.has(`${recipe}/${step}/${technique}`),
      ),
    ).toEqual([])
  })
})

describe('stepImagesOf', () => {
  const sharedBinding = imageBindings.find(otherRecipeWithImage)
  const dishBinding = steps.find(({ kind }) => kind === 'RECIPE_DISH')
  if (!sharedBinding || !dishBinding) {
    throw new Error('The manifest has no shared picture or no dish step')
  }
  const image = images.find(({ key }) => key === sharedBinding.image)
  if (!image) throw new Error('The manifest has no such image')
  const reviewedStep = stepTextOf(sharedBinding)

  it('gives the reviewed step the address of its stored picture', () => {
    expect(stepImagesOf(reviewedStep, [DISH_IMAGE], BASE_URL)).toEqual([
      {
        url: `${BASE_URL}/${stepImageObjectKeyOf(image)}`,
        width: image.width,
        height: image.height,
      },
    ])
  })

  it('gives a serving step the picture of the finished dish', () => {
    expect(
      stepImagesOf(stepTextOf(dishBinding), [DISH_IMAGE], BASE_URL),
    ).toEqual([
      { url: `${BASE_URL}/${DISH_IMAGE.objectKey}`, width: 288, height: 288 },
    ])
  })

  it('gives a serving step nothing while the dish has no picture', () => {
    expect(stepImagesOf(stepTextOf(dishBinding), [], BASE_URL)).toEqual([])
  })

  it('drops the picture when the step text changed', () => {
    expect(
      stepImagesOf(
        { ...reviewedStep, text: `${reviewedStep.text} ` },
        [DISH_IMAGE],
        BASE_URL,
      ),
    ).toEqual([])
    expect(
      stepImagesOf(
        { ...stepTextOf(dishBinding), text: 'Serve it.' },
        [DISH_IMAGE],
        BASE_URL,
      ),
    ).toEqual([])
  })

  it('drops the picture for another version of the recipe', () => {
    expect(
      stepImagesOf(
        { ...reviewedStep, version: reviewedStep.version + 1 },
        [DISH_IMAGE],
        BASE_URL,
      ),
    ).toEqual([])
  })

  it('gives nothing for a step that is not in the manifest', () => {
    expect(
      stepImagesOf({ ...reviewedStep, localId: 'not-a-step' }, [], BASE_URL),
    ).toEqual([])
  })

  it('gives steps of different recipes the same stored picture', () => {
    const other = otherRecipeWithImage(sharedBinding)
    if (!other) throw new Error('The picture is used by one recipe only')

    expect(stepImagesOf(stepTextOf(other), [], BASE_URL)).toEqual(
      stepImagesOf(reviewedStep, [], BASE_URL),
    )
  })

  it('gives nothing while no image address is configured', () => {
    expect(stepImagesOf(reviewedStep, [DISH_IMAGE], undefined)).toEqual([])
  })
})
