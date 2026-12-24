export interface ImageSize {
  width: number
  height: number
}

export type ImageOwner =
  | { kind: 'recipe'; slug: string; version: number }
  | { kind: 'food'; foodKey: string; revision: number }

export interface StoredObject {
  objectKey: string
  bytes: Buffer
  sha256: string
}

export interface ImageCandidate extends ImageSize, StoredObject {
  owner: ImageOwner
}

export interface ImageStorage {
  findSha256(objectKey: string): Promise<string | null>
  put(object: StoredObject): Promise<'stored' | 'exists'>
  hasObjectsUnder(prefix: string): Promise<boolean>
}

export interface ImageUploadReport {
  uploaded: string[]
  recorded: string[]
  alreadyStored: string[]
  missingOwner: string[]
  conflicts: ObjectConflict[]
}

export interface ObjectConflict {
  objectKey: string
  message: string
}

export interface StepImageUploadReport {
  uploaded: string[]
  alreadyStored: string[]
  missingFiles: string[]
  conflicts: ObjectConflict[]
}
