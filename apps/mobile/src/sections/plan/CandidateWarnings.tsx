import { useTranslation } from 'react-i18next'

import type { PlanCandidate } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { AllergenLines } from '@/components/organisms/AllergenLines'

import { CANDIDATE_WARNING_KEYS } from './constants'

type CandidateWarningsProps = Pick<PlanCandidate, 'portions' | 'warnings'>

export function CandidateWarnings({
  portions,
  warnings,
}: CandidateWarningsProps) {
  const { t } = useTranslation('plan')

  return (
    <>
      <AllergenLines badges={portions.map(({ badge }) => badge)} />
      {warnings.map(({ code, personId }) => (
        <Text
          key={`${code}-${personId ?? ''}`}
          variant="subtitle"
          color="warning"
        >
          {t(CANDIDATE_WARNING_KEYS[code], {
            name: portions.find((portion) => portion.personId === personId)
              ?.name,
          })}
        </Text>
      ))}
    </>
  )
}
