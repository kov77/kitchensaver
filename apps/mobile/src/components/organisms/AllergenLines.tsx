import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { describeAllergens, summarizeAllergens } from '@/core/allergens'

type AllergenLinesProps = {
  badges: Parameters<typeof summarizeAllergens>[0]
}

export function AllergenLines({ badges }: AllergenLinesProps) {
  const { t } = useTranslation('common')
  const allergens = summarizeAllergens(badges)

  return (
    <>
      {allergens.contains.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-contains', {
            list: describeAllergens(allergens.contains),
          })}
        </Text>
      ) : null}
      {allergens.mayContain.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-may-contain', {
            list: describeAllergens(allergens.mayContain),
          })}
        </Text>
      ) : null}
      {allergens.possible.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-possible', {
            list: describeAllergens(allergens.possible),
          })}
        </Text>
      ) : null}
      {allergens.hasUnverified ? (
        <Text variant="subtitle" color="warning">
          {t('allergens-unverified')}
        </Text>
      ) : null}
    </>
  )
}
