import { createHash } from 'node:crypto'

import * as zod from 'zod'

import type { CatalogImageDto } from './catalog-images.dto.js'
import { MAX_IMAGE_BYTES, TECHNIQUE_IMAGE_PREFIX } from './constants.js'
import { toCatalogImages, type StoredImage } from './image-urls.js'
import manifestJson from './technique-images.json' with { type: 'json' }

const SHA256_PATTERN = /^[0-9a-f]{64}$/

const KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

const MANIFEST_SCHEMA_VERSION = 1

export const techniqueManifestSchema = zod.object({
  schemaVersion: zod.literal(MANIFEST_SCHEMA_VERSION),
  techniques: zod.array(
    zod.object({
      key: zod.string().regex(KEY_PATTERN),
      sha256: zod.string().regex(SHA256_PATTERN),
      width: zod.number().int().positive(),
      height: zod.number().int().positive(),
      byteSize: zod.number().int().positive().max(MAX_IMAGE_BYTES),
    }),
  ),
  steps: zod.array(
    zod.object({
      recipe: zod.string().regex(KEY_PATTERN),
      version: zod.number().int().min(1),
      step: zod.string().min(1),
      textSha256: zod.string().regex(SHA256_PATTERN),
      technique: zod.string().regex(KEY_PATTERN),
    }),
  ),
})

export type TechniqueManifest = zod.infer<typeof techniqueManifestSchema>

export type TechniqueImage = TechniqueManifest['techniques'][number]

export interface RecipeStepText {
  slug: string
  version: number
  localId: string
  text: string
}

interface StepBinding {
  textSha256: string
  image: StoredImage
}

export function techniqueObjectKeyOf({ key, sha256, width }: TechniqueImage) {
  return `${TECHNIQUE_IMAGE_PREFIX}/${key}/${sha256}-${width}.webp`
}

function stepKeyOf(slug: string, version: number, localId: string) {
  return `${slug}@${version}/${localId}`
}

function indexSteps({ techniques, steps }: TechniqueManifest) {
  const techniqueByKey = new Map(
    techniques.map((technique) => [technique.key, technique]),
  )
  const bindings = new Map<string, StepBinding>()
  for (const { recipe, version, step, textSha256, technique } of steps) {
    const found = techniqueByKey.get(technique)
    if (!found) throw new Error(`Unknown technique ${technique}`)
    const key = stepKeyOf(recipe, version, step)
    if (bindings.has(key)) throw new Error(`Two pictures for step ${key}`)
    bindings.set(key, {
      textSha256,
      image: {
        objectKey: techniqueObjectKeyOf(found),
        width: found.width,
        height: found.height,
      },
    })
  }
  return bindings
}

export const techniqueManifest = techniqueManifestSchema.parse(manifestJson)

const stepBindings = indexSteps(techniqueManifest)

export function stepImagesOf(
  { slug, version, localId, text }: RecipeStepText,
  baseUrl: string | undefined,
): CatalogImageDto[] {
  const binding = stepBindings.get(stepKeyOf(slug, version, localId))
  if (!binding) return []
  const textSha256 = createHash('sha256').update(text).digest('hex')
  if (textSha256 !== binding.textSha256) return []
  return toCatalogImages([binding.image], baseUrl)
}
