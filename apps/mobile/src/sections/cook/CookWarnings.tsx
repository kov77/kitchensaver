import { useTranslation } from 'react-i18next'

import type { MealPortion, PlanMealDetail } from '@/api/types'
import { DishWarnings } from '@/components/organisms/DishWarnings'

import { WARNING_KEYS } from './constants'

type CookWarningsProps = {
  portions: readonly MealPortion[]
  warnings: PlanMealDetail['review']['warnings']
}

export function CookWarnings({ portions, warnings }: CookWarningsProps) {
  const { t } = useTranslation('cook')

  return (
    <DishWarnings
      badges={portions.flatMap(({ check: { badge } }) =>
        badge ? [badge] : [],
      )}
      notes={[
        ...portions
          .filter(({ check: { badge } }) => !badge)
          .map(({ name }) => t('portion-not-checked', { name })),
        ...warnings.map((code) => t(WARNING_KEYS[code])),
      ]}
    />
  )
}
