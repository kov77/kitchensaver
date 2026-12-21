import { describe, expect, it } from 'vitest'

import {
  loadReleaseManifest,
  releaseManifestSchema,
  selectReleaseRecords,
  type ReleaseManifest,
} from './catalog-release.js'
import { loadFoodRecords } from './food-dataset.js'
import { loadRecipeRecords } from './recipe-dataset.js'
import { validateRecipe } from './recipe-validation.js'

const foods = loadFoodRecords(
  new URL('../../../../data/foods/foods.json', import.meta.url),
)
const recipes = loadRecipeRecords(
  new URL('../../test/fixtures/catalog-recipes/', import.meta.url).pathname,
).filter(({ slug }) => slug === 'spinach-cheddar-omelet')
const byKey = new Map(foods.map((food) => [food.key, food]))

function manifestWith(
  changes: Partial<ReleaseManifest['recipes'][number]> = {},
) {
  const [omelet] = recipes
  if (!omelet) throw new Error('The omelet fixture is missing')
  return {
    name: 'test',
    foods: foods.length,
    recipes: [
      {
        slug: omelet.slug,
        version: omelet.version,
        inputHash: validateRecipe(omelet, byKey).inputHash,
        ...changes,
      },
    ],
  }
}

describe('selectReleaseRecords', () => {
  it('selects the recipes of the release when versions and hashes match', () => {
    const { selected } = selectReleaseRecords({
      manifest: manifestWith(),
      foods,
      recipes,
    })

    expect(selected.map(({ slug }) => slug)).toEqual(['spinach-cheddar-omelet'])
  })

  it.each([
    ['another version', { version: 9 }, /version 1, release 9/],
    ['another input hash', { inputHash: 'f'.repeat(16) }, /input hash/],
    [
      'a recipe that is not in the folder',
      { slug: 'not-here' },
      /missing from the recipe folder/,
    ],
  ])('refuses %s', (_name, changes, message) => {
    expect(() =>
      selectReleaseRecords({ manifest: manifestWith(changes), foods, recipes }),
    ).toThrow(message)
  })

  it('refuses a food file of another size', () => {
    expect(() =>
      selectReleaseRecords({
        manifest: { ...manifestWith(), foods: foods.length + 1 },
        foods,
        recipes,
      }),
    ).toThrow(/foods/)
  })
})

describe('releaseManifestSchema', () => {
  it('refuses the same recipe twice and a short hash', () => {
    const manifest = manifestWith()
    const [entry] = manifest.recipes

    expect(
      releaseManifestSchema.safeParse({
        ...manifest,
        recipes: [entry, entry],
      }).success,
    ).toBe(false)
    expect(
      releaseManifestSchema.safeParse(manifestWith({ inputHash: 'abc' }))
        .success,
    ).toBe(false)
  })

  it('accepts the committed release manifest shape', () => {
    expect(releaseManifestSchema.safeParse(manifestWith()).success).toBe(true)
  })
})

describe('the committed catalog release', () => {
  it('matches the recipes and foods of the data folder', () => {
    const manifest = loadReleaseManifest(
      new URL(
        '../../../../data/releases/catalog-2026-12-21.json',
        import.meta.url,
      ).pathname,
    )
    const committed = loadRecipeRecords(
      new URL('../../../../data/recipes/', import.meta.url).pathname,
    )

    const { selected } = selectReleaseRecords({
      manifest,
      foods,
      recipes: committed,
    })

    expect(selected).toHaveLength(500)
    expect(manifest.foods).toBe(210)
  })
})
