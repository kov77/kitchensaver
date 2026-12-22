import { useTranslation } from 'react-i18next'

export function useShoppingAmountText() {
  const { t } = useTranslation('plan')

  return (requiredG: number, optionalG: number) =>
    [
      requiredG > 0 ? t('shopping-amount', { grams: requiredG }) : null,
      optionalG > 0
        ? t('shopping-amount-optional', { grams: optionalG })
        : null,
    ]
      .filter(Boolean)
      .join(' + ')
}
