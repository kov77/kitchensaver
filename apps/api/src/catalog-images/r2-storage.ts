import {
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3'

import type { R2StorageEnv } from '../config/env.js'
import { IMAGE_CACHE_CONTROL, IMAGE_CONTENT_TYPE } from './constants.js'
import type { ImageStorage } from './types.js'

const NOT_FOUND = 404
const PRECONDITION_FAILED = 412
const SHA256_METADATA = 'sha256'

export function createR2Storage({
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
}: R2StorageEnv): ImageStorage {
  const client = new S3Client({
    region: 'auto',
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  })
  return {
    async findSha256(objectKey) {
      try {
        const { Metadata } = await client.send(
          new HeadObjectCommand({ Bucket: R2_BUCKET, Key: objectKey }),
        )
        return Metadata?.[SHA256_METADATA] ?? ''
      } catch (error) {
        if (
          error instanceof S3ServiceException &&
          error.$metadata.httpStatusCode === NOT_FOUND
        ) {
          return null
        }
        throw error
      }
    },
    async hasObjectsUnder(prefix) {
      const { KeyCount } = await client.send(
        new ListObjectsV2Command({
          Bucket: R2_BUCKET,
          Prefix: prefix,
          MaxKeys: 1,
        }),
      )
      return (KeyCount ?? 0) > 0
    },
    async put({ objectKey, bytes, sha256 }) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET,
            Key: objectKey,
            Body: bytes,
            ContentType: IMAGE_CONTENT_TYPE,
            CacheControl: IMAGE_CACHE_CONTROL,
            Metadata: { [SHA256_METADATA]: sha256 },
            IfNoneMatch: '*',
          }),
        )
        return 'stored'
      } catch (error) {
        if (
          error instanceof S3ServiceException &&
          error.$metadata.httpStatusCode === PRECONDITION_FAILED
        ) {
          return 'exists'
        }
        throw error
      }
    },
  }
}
