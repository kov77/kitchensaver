import { createHash } from 'node:crypto'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, onTestFinished } from 'vitest'

import {
  imageManifestSchema,
  loadImageCandidates,
  objectKeyOf,
  type ImageManifest,
} from './catalog-images.js'

function webpBytes(size: number, seed: number) {
  const bytes = Buffer.alloc(64, seed)
  bytes.write('RIFF', 0, 'latin1')
  bytes.writeUInt32LE(56, 4)
  bytes.write('WEBP', 8, 'latin1')
  bytes.write('VP8 ', 12, 'latin1')
  bytes[23] = 0x9d
  bytes[24] = 0x01
  bytes[25] = 0x2a
  bytes.writeUInt16LE(size, 26)
  bytes.writeUInt16LE(size, 28)
  return bytes
}

function sha256Of(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

function releaseFolder() {
  const root = mkdtempSync(join(tmpdir(), 'release-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'assets', 'recipe'), { recursive: true })
  mkdirSync(join(root, 'assets', 'food'), { recursive: true })
  const recipe = webpBytes(288, 1)
  const food = webpBytes(288, 2)
  writeFileSync(join(root, 'assets/recipe/soup.v2.webp'), recipe)
  writeFileSync(join(root, 'assets/food/almonds.r1.webp'), food)
  const manifest: ImageManifest = {
    recipes: [
      {
        key: 'soup',
        version: 2,
        path: 'assets/recipe/soup.v2.webp',
        sha256: sha256Of(recipe),
        visualReviewed: true,
      },
    ],
    foods: [
      {
        key: 'food:almonds',
        version: 1,
        path: 'assets/food/almonds.r1.webp',
        sha256: sha256Of(food),
        visualReviewed: true,
      },
    ],
  }
  return { root, manifest, recipe }
}

describe('objectKeyOf', () => {
  it('names objects by owner, version, content hash and width', () => {
    const sha = 'a'.repeat(64)

    expect(
      objectKeyOf({ kind: 'recipe', slug: 'soup', version: 2 }, sha, 288),
    ).toBe(`catalog/v1/recipes/soup/2/${sha}-288.webp`)
    expect(
      objectKeyOf(
        { kind: 'food', foodKey: 'food:almonds', revision: 1 },
        sha,
        288,
      ),
    ).toBe(`catalog/v1/foods/almonds/1/${sha}-288.webp`)
  })
})

describe('loadImageCandidates', () => {
  it('reads every image with its size and object key', () => {
    const { root, manifest } = releaseFolder()

    const candidates = loadImageCandidates(root, manifest)

    expect(
      candidates.map(({ owner, width, height }) => [owner.kind, width, height]),
    ).toEqual([
      ['recipe', 288, 288],
      ['food', 288, 288],
    ])
  })

  it('refuses a file whose checksum differs', () => {
    const { root, manifest } = releaseFolder()
    writeFileSync(join(root, 'assets/recipe/soup.v2.webp'), webpBytes(288, 9))

    expect(() => loadImageCandidates(root, manifest)).toThrow(
      /Checksum mismatch/,
    )
  })

  it('refuses a path that leaves the folder of its kind', () => {
    const { root, manifest, recipe: bytes } = releaseFolder()
    writeFileSync(join(root, 'assets/food/other.webp'), bytes)
    const [recipe] = manifest.recipes
    if (!recipe) throw new Error('The manifest has no recipe')

    expect(() =>
      loadImageCandidates(root, {
        ...manifest,
        recipes: [{ ...recipe, path: 'assets/recipe/../food/other.webp' }],
      }),
    ).toThrow(/outside its release folder/)
  })

  it('refuses a link to a file outside the release', () => {
    const { root, manifest, recipe } = releaseFolder()
    const outside = mkdtempSync(join(tmpdir(), 'outside-'))
    onTestFinished(() => rmSync(outside, { recursive: true, force: true }))
    writeFileSync(join(outside, 'soup.webp'), recipe)
    rmSync(join(root, 'assets/recipe/soup.v2.webp'))
    symlinkSync(
      join(outside, 'soup.webp'),
      join(root, 'assets/recipe/soup.v2.webp'),
    )

    expect(() => loadImageCandidates(root, manifest)).toThrow(
      /outside its release folder/,
    )
  })

  it('refuses a file that is not a WebP image', () => {
    const { root, manifest } = releaseFolder()
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    writeFileSync(join(root, 'assets/recipe/soup.v2.webp'), png)
    const [recipe] = manifest.recipes
    if (!recipe) throw new Error('The manifest has no recipe')

    expect(() =>
      loadImageCandidates(root, {
        ...manifest,
        recipes: [{ ...recipe, sha256: sha256Of(png) }],
      }),
    ).toThrow(/Not a WebP image/)
  })

  it('refuses the same recipe version twice', () => {
    const { root, manifest } = releaseFolder()

    expect(() =>
      loadImageCandidates(root, {
        ...manifest,
        recipes: [...manifest.recipes, ...manifest.recipes],
      }),
    ).toThrow(/Duplicate recipe image/)
  })
})

describe('imageManifestSchema', () => {
  it('refuses an image that was not reviewed and a food key without its prefix', () => {
    const { manifest } = releaseFolder()
    const [recipe] = manifest.recipes
    const [food] = manifest.foods

    expect(
      imageManifestSchema.safeParse({
        ...manifest,
        recipes: [{ ...recipe, visualReviewed: false }],
      }).success,
    ).toBe(false)
    expect(
      imageManifestSchema.safeParse({
        ...manifest,
        foods: [{ ...food, key: 'almonds' }],
      }).success,
    ).toBe(false)
  })
})
