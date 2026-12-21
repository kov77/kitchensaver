export interface ImageSize {
  width: number
  height: number
}

export type ImageOwner =
  | { kind: 'recipe'; slug: string; version: number }
  | { kind: 'food'; foodKey: string; revision: number }

export interface ImageCandidate extends ImageSize {
  owner: ImageOwner
  bytes: Buffer
  sha256: string
  objectKey: string
}

export interface ImageStorage {
  findSha256(objectKey: string): Promise<string | null>
  put(candidate: ImageCandidate): Promise<'stored' | 'exists'>
}

export interface ImageUploadReport {
  uploaded: string[]
  recorded: string[]
  alreadyStored: string[]
  missingOwner: string[]
  conflicts: { objectKey: string; message: string }[]
}
