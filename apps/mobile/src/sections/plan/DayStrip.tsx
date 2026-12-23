import { useTranslation } from 'react-i18next'

import { ChipCarousel } from '@/components/molecules/ChipCarousel'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

type DayStripProps = {
  days: readonly string[]
  selectedDay: string
  onSelect: (day: string) => void
}

export function DayStrip({ days, selectedDay, onSelect }: DayStripProps) {
  const { t } = useTranslation('plan')

  return (
    <ChipCarousel
      testID="day-strip"
      options={days.map((day) => ({
        value: day,
        label: formatDisplayDay(parseIsoDate(day)),
      }))}
      value={selectedDay}
      previousLabel={t('days-earlier')}
      nextLabel={t('days-later')}
      onChange={onSelect}
    />
  )
}
