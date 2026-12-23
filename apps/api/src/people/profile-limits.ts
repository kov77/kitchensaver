import { ApiException } from '../common/api-exception.js'
import type { AccountLimits } from '../entitlements/entitlements.service.js'
import type { Prisma } from '../generated/prisma/client.js'

export async function assertCanCreateProfile(
  { personProfile }: Prisma.TransactionClient,
  accountId: string,
  { profiles }: AccountLimits,
) {
  const count = await personProfile.count({ where: { accountId } })
  if (count < profiles) return
  throw new ApiException(
    409,
    'PROFILE_LIMIT_REACHED',
    'The limit of profiles is reached',
    { limit: profiles },
  )
}
