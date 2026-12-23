import { Injectable } from '@nestjs/common'

export interface AccountLimits {
  profiles: number
}

const FREE_LIMITS: AccountLimits = { profiles: 2 }

@Injectable()
export class EntitlementsService {
  getLimits(_accountId: string): Promise<AccountLimits> {
    return Promise.resolve(FREE_LIMITS)
  }
}
