import { createHash } from 'node:crypto'

import * as zod from 'zod'

import type { CatalogImageDto } from './catalog-images.dto.js'
import { MAX_IMAGE_BYTES, TECHNIQUE_IMAGE_PREFIX } from './constants.js'
import { toCatalogImages, type StoredImage } from './image-urls.js'
import manifestJson from './step-images.json' with { type: 'json' }

const SHA256_PATTERN = /^[0-9a-f]{64}$/

const KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

const MANIFEST_SCHEMA_VERSION = 2

const stepFields = {
  recipe: zod.string().regex(KEY_PATTERN),
  version: zod.number().int().min(1),
  step: zod.string().min(1),
  textSha256: zod.string().regex(SHA256_PATTERN),
}

export const stepImageManifestSchema = zod.object({
  schemaVersion: zod.literal(MANIFEST_SCHEMA_VERSION),
  images: zod.array(
    zod.object({
      key: zod.string().regex(KEY_PATTERN),
      sha256: zod.string().regex(SHA256_PATTERN),
      width: zod.number().int().positive(),
      height: zod.number().int().positive(),
      byteSize: zod.number().int().positive().max(MAX_IMAGE_BYTES),
    }),
  ),
  steps: zod.array(
    zod.discriminatedUnion('kind', [
      zod.object({
        ...stepFields,
        kind: zod.literal('IMAGE'),
        image: zod.string().regex(KEY_PATTERN),
      }),
      zod.object({ ...stepFields, kind: zod.literal('RECIPE_DISH') }),
    ]),
  ),
})

export type StepImageManifest = zod.infer<typeof stepImageManifestSchema>

export type StepImage = StepImageManifest['images'][number]

export interface RecipeStepText {
  slug: string
  version: number
  localId: string
  text: string
}

interface StepPicture {
  textSha256: string
  image: StoredImage | 'RECIPE_DISH'
}

export function stepImageObjectKeyOf({ key, sha256, width }: StepImage) {
  return `${TECHNIQUE_IMAGE_PREFIX}/${key}/${sha256}-${width}.webp`
}

function stepKeyOf(slug: string, version: number, localId: string) {
  return `${slug}@${version}/${localId}`
}

function indexSteps({ images, steps }: StepImageManifest) {
  const imageByKey = new Map(images.map((image) => [image.key, image]))
  const pictures = new Map<string, StepPicture>()
  for (const binding of steps) {
    const key = stepKeyOf(binding.recipe, binding.version, binding.step)
    if (pictures.has(key)) throw new Error(`Two pictures for step ${key}`)
    if (binding.kind === 'RECIPE_DISH') {
      pictures.set(key, {
        textSha256: binding.textSha256,
        image: 'RECIPE_DISH',
      })
      continue
    }
    const found = imageByKey.get(binding.image)
    if (!found) throw new Error(`Unknown step image ${binding.image}`)
    pictures.set(key, {
      textSha256: binding.textSha256,
      image: {
        objectKey: stepImageObjectKeyOf(found),
        width: found.width,
        height: found.height,
      },
    })
  }
  return pictures
}

export const stepImageManifest = stepImageManifestSchema.parse(manifestJson)

const stepPictures = indexSteps(stepImageManifest)

export function stepImagesOf(
  { slug, version, localId, text }: RecipeStepText,
  dishImages: readonly StoredImage[],
  baseUrl: string | undefined,
): CatalogImageDto[] {
  const picture = stepPictures.get(stepKeyOf(slug, version, localId))
  if (!picture) return []
  const textSha256 = createHash('sha256').update(text).digest('hex')
  if (textSha256 !== picture.textSha256) return []
  if (picture.image === 'RECIPE_DISH') {
    return toCatalogImages(dishImages, baseUrl)
  }
  return toCatalogImages([picture.image], baseUrl)
}
