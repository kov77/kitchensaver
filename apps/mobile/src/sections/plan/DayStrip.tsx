import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ScrollView,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { IconButton } from '@/components/atoms/IconButton'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'

import { DAY_STRIP } from './constants'
import { styles } from './DayStrip.styles'

type DayStripProps = {
  days: readonly string[]
  selectedDay: string
  onSelect: (day: string) => void
}

export function DayStrip({ days, selectedDay, onSelect }: DayStripProps) {
  const { t } = useTranslation('plan')
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [viewport, setViewport] = useState({
    offset: 0,
    width: 0,
    contentWidth: 0,
  })
  const [selectedChip, setSelectedChip] = useState<{
    day: string
    x: number
    width: number
  } | null>(null)
  const { offset, width, contentWidth } = viewport
  const maxOffset = contentWidth - width
  const isScrollable = maxOffset > DAY_STRIP.edgeTolerance

  const scrollBy = (direction: -1 | 1) =>
    scrollRef.current?.scrollTo({
      x: Math.min(
        maxOffset,
        Math.max(0, offset + direction * width * DAY_STRIP.scrollShare),
      ),
      animated: true,
    })

  const rememberSelected = (
    day: string,
    { nativeEvent: { layout } }: LayoutChangeEvent,
  ) => {
    if (day === selectedDay) setSelectedChip({ day, ...layout })
  }

  const revealSelected = useEffectEvent(() => {
    if (!selectedChip || selectedChip.day !== selectedDay || width === 0) {
      return
    }
    const chipEnd = selectedChip.x + selectedChip.width
    if (selectedChip.x >= offset && chipEnd <= offset + width) return
    scrollRef.current?.scrollTo({
      x: Math.max(0, Math.min(selectedChip.x, maxOffset)),
      animated: false,
    })
  })

  useEffect(() => {
    revealSelected()
  }, [selectedChip, width, maxOffset])

  return (
    <View style={styles.strip}>
      {isScrollable ? (
        <IconButton
          icon="previous"
          accessibilityLabel={t('days-earlier')}
          isDisabled={offset <= DAY_STRIP.edgeTolerance}
          onPress={() => scrollBy(-1)}
        />
      ) : null}
      <ScrollView
        ref={scrollRef}
        testID="day-strip"
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={DAY_STRIP.scrollThrottleMs}
        style={styles.scroll}
        contentContainerStyle={styles.days}
        onLayout={({ nativeEvent }) =>
          setViewport((current) => ({
            ...current,
            width: nativeEvent.layout.width,
          }))
        }
        onContentSizeChange={(nextContentWidth) =>
          setViewport((current) => ({
            ...current,
            contentWidth: nextContentWidth,
          }))
        }
        onScroll={({ nativeEvent }) =>
          setViewport((current) => ({
            ...current,
            offset: nativeEvent.contentOffset.x,
          }))
        }
      >
        {days.map((day) => (
          <View key={day} onLayout={(event) => rememberSelected(day, event)}>
            <Chip
              label={formatDisplayDay(parseIsoDate(day))}
              role="radio"
              isSelected={day === selectedDay}
              onPress={() => onSelect(day)}
            />
          </View>
        ))}
      </ScrollView>
      {isScrollable ? (
        <IconButton
          icon="next"
          accessibilityLabel={t('days-later')}
          isDisabled={offset >= maxOffset - DAY_STRIP.edgeTolerance}
          onPress={() => scrollBy(1)}
        />
      ) : null}
    </View>
  )
}
