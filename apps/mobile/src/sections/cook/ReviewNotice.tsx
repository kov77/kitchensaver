import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { MealPortion, PlanMealDetail } from '@/api/types'
import { Text } from '@/components/atoms/Text'

import { styles } from './Card.styles'

type ReviewNoticeProps = {
  review: PlanMealDetail['review']
  portions: readonly MealPortion[]
}

export function ReviewNotice({ review, portions }: ReviewNoticeProps) {
  const { t } = useTranslation('cook')
  const nameOf = (personId: string | null) =>
    portions.find((portion) => portion.personId === personId)?.name ?? ''

  return (
    <>
      {review.required ? (
        <View accessibilityRole="alert" style={styles.notice}>
          <Text variant="button" color="warning">
            {t('review-title')}
          </Text>
          <Text variant="body">{t('review-body')}</Text>
          {review.reasons.map(({ code, personId }) => (
            <Text key={`${code}-${personId ?? ''}`} variant="body">
              {code === 'NEEDS_VERIFICATION' && personId === null
                ? t('review-NEEDS_VERIFICATION-nobody')
                : t(`review-${code}`, { name: nameOf(personId) })}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  )
}
