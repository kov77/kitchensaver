import { useTranslation } from 'react-i18next'

import type { PlanCandidate } from '@/api/types'
import { DishWarnings } from '@/components/organisms/DishWarnings'

import { CANDIDATE_WARNING_KEYS } from './constants'

type CandidateWarningsProps = Pick<PlanCandidate, 'portions' | 'warnings'>

export function CandidateWarnings({
  portions,
  warnings,
}: CandidateWarningsProps) {
  const { t } = useTranslation('plan')

  return (
    <DishWarnings
      badges={portions.map(({ badge }) => badge)}
      notes={warnings.map(({ code, personId }) =>
        t(CANDIDATE_WARNING_KEYS[code], {
          name: portions.find((portion) => portion.personId === personId)?.name,
        }),
      )}
    />
  )
}
