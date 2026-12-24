import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { describe, expect, it, test } from 'vitest'
import * as zod from 'zod'

import { loadRecipeRecords } from '../catalog/recipe-dataset.js'
import {
  stepImagesOf,
  techniqueManifest,
  techniqueObjectKeyOf,
} from './technique-images.js'

const BASE_URL = 'https://images.example.test'

const recipes = new Map(
  loadRecipeRecords(
    new URL('../../../../data/recipes/', import.meta.url).pathname,
  ).map((recipe) => [recipe.slug, recipe]),
)

const reviewSchema = zod.object({
  rejected: zod.array(
    zod.object({
      recipe: zod.string(),
      step: zod.string(),
      technique: zod.string(),
    }),
  ),
})

const review = reviewSchema.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../../data/techniques/review.json', import.meta.url),
      'utf8',
    ),
  ),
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

type StepBinding = (typeof techniqueManifest.steps)[number]

function otherRecipeWithPicture({ technique, recipe }: StepBinding) {
  return techniqueManifest.steps.find(
    (binding) => binding.technique === technique && binding.recipe !== recipe,
  )
}

const sharedBinding = techniqueManifest.steps.find(otherRecipeWithPicture)

describe('the technique picture manifest', () => {
  it('binds pictures to steps of the committed catalog', () => {
    expect(techniqueManifest.steps.length).toBeGreaterThan(0)
  })

  test.each(
    techniqueManifest.steps.map((binding) => [
      `${binding.recipe}/${binding.step}`,
      binding,
    ]),
  )('%s matches the recipe version and the exact step text', (_, binding) => {
    const { recipe, step } = recipeStepOf(binding.recipe, binding.step)

    expect(recipe.version).toBe(binding.version)
    expect(sha256Of(step.text.en)).toBe(binding.textSha256)
  })

  it('gives a step at most one picture', () => {
    const steps = techniqueManifest.steps.map(
      ({ recipe, version, step }) => `${recipe}@${version}/${step}`,
    )

    expect(new Set(steps).size).toBe(steps.length)
  })

  it('stores every picture once under its own content hash', () => {
    const { techniques } = techniqueManifest

    expect(new Set(techniques.map(({ key }) => key)).size).toBe(
      techniques.length,
    )
    expect(new Set(techniques.map(({ sha256 }) => sha256)).size).toBe(
      techniques.length,
    )
    expect(
      techniques.every(
        (technique) =>
          techniqueObjectKeyOf(technique) ===
          `catalog/v1/techniques/${technique.key}/${technique.sha256}-${technique.width}.webp`,
      ),
    ).toBe(true)
  })

  it('keeps the 4:3 shape of the approved photos', () => {
    expect(
      techniqueManifest.techniques.every(
        ({ width, height }) => width * 3 === height * 4,
      ),
    ).toBe(true)
  })

  it('never binds a candidate that the review rejected', () => {
    const bound = new Set(
      techniqueManifest.steps.map(
        ({ recipe, step, technique }) => `${recipe}/${step}/${technique}`,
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
  if (!sharedBinding) throw new Error('No picture is shared by two steps')
  const { recipe, step } = recipeStepOf(
    sharedBinding.recipe,
    sharedBinding.step,
  )
  const technique = techniqueManifest.techniques.find(
    ({ key }) => key === sharedBinding.technique,
  )
  if (!technique) throw new Error('The manifest has no such technique')
  const reviewedStep = {
    slug: recipe.slug,
    version: recipe.version,
    localId: step.id,
    text: step.text.en,
  }

  it('gives the reviewed step the address of its shared picture', () => {
    expect(stepImagesOf(reviewedStep, BASE_URL)).toEqual([
      {
        url: `${BASE_URL}/${techniqueObjectKeyOf(technique)}`,
        width: technique.width,
        height: technique.height,
      },
    ])
  })

  it('drops the picture when the step text changed', () => {
    expect(
      stepImagesOf({ ...reviewedStep, text: `${step.text.en} ` }, BASE_URL),
    ).toEqual([])
  })

  it('drops the picture for another version of the recipe', () => {
    expect(
      stepImagesOf(
        { ...reviewedStep, version: reviewedStep.version + 1 },
        BASE_URL,
      ),
    ).toEqual([])
  })

  it('gives nothing for a step without a reviewed picture', () => {
    expect(
      stepImagesOf({ ...reviewedStep, localId: 'not-a-step' }, BASE_URL),
    ).toEqual([])
  })

  it('gives steps of different recipes the same stored picture', () => {
    const other = otherRecipeWithPicture(sharedBinding)
    if (!other) throw new Error('The picture is used by one recipe only')
    const { step: otherStep } = recipeStepOf(other.recipe, other.step)

    expect(
      stepImagesOf(
        {
          slug: other.recipe,
          version: other.version,
          localId: other.step,
          text: otherStep.text.en,
        },
        BASE_URL,
      ),
    ).toEqual(stepImagesOf(reviewedStep, BASE_URL))
  })

  it('gives nothing while no image address is configured', () => {
    expect(stepImagesOf(reviewedStep, undefined)).toEqual([])
  })
})
