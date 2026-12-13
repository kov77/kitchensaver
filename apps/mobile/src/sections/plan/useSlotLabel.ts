import { useTranslation } from 'react-i18next'

import type { ShoppingListMeal } from '@/api/types'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

import { MEAL_LABEL_KEYS } from './constants'

export function useSlotLabel() {
  const { t } = useTranslation('plan')

  return ({ mealDate, mealType }: ShoppingListMeal) =>
    t('shopping-meal-slot', {
      day: formatDisplayDay(parseIsoDate(mealDate)),
      meal: t(MEAL_LABEL_KEYS[mealType]),
    })
}
