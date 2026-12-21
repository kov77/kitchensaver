import { ScrollView } from 'react-native'

import { Chip } from '@/components/atoms/Chip'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

import { styles } from './DayStrip.styles'

type DayStripProps = {
  days: readonly string[]
  selectedDay: string
  onSelect: (day: string) => void
}

export function DayStrip({ days, selectedDay, onSelect }: DayStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.days}
    >
      {days.map((day) => (
        <Chip
          key={day}
          label={formatDisplayDay(parseIsoDate(day))}
          role="radio"
          isSelected={day === selectedDay}
          onPress={() => onSelect(day)}
        />
      ))}
    </ScrollView>
  )
}
