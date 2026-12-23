import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ScrollView,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native'

import { Chip } from '@/components/atoms/Chip'
import { IconButton } from '@/components/atoms/IconButton'

import { CHIP_CAROUSEL } from './constants'
import { styles } from './ChipCarousel.styles'

type ChipCarouselProps<Value extends string> = {
  options: readonly { value: Value; label: string }[]
  value: Value
  previousLabel: string
  nextLabel: string
  testID?: string
  onChange: (value: Value) => void
}

export function ChipCarousel<Value extends string>({
  options,
  value: selectedValue,
  previousLabel,
  nextLabel,
  testID,
  onChange,
}: ChipCarouselProps<Value>) {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [viewport, setViewport] = useState({
    offset: 0,
    width: 0,
    contentWidth: 0,
  })
  const [selectedChip, setSelectedChip] = useState<{
    value: Value
    x: number
    width: number
  } | null>(null)
  const { offset, width, contentWidth } = viewport
  const maxOffset = contentWidth - width
  const isScrollable = maxOffset > CHIP_CAROUSEL.edgeTolerance

  const scrollBy = (direction: -1 | 1) =>
    scrollRef.current?.scrollTo({
      x: Math.min(
        maxOffset,
        Math.max(0, offset + direction * width * CHIP_CAROUSEL.scrollShare),
      ),
      animated: true,
    })

  const rememberSelected = (
    value: Value,
    { nativeEvent: { layout } }: LayoutChangeEvent,
  ) => {
    if (value === selectedValue) setSelectedChip({ value, ...layout })
  }

  const revealSelected = useEffectEvent(() => {
    if (!selectedChip || selectedChip.value !== selectedValue || width === 0) {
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
          accessibilityLabel={previousLabel}
          isDisabled={offset <= CHIP_CAROUSEL.edgeTolerance}
          onPress={() => scrollBy(-1)}
        />
      ) : null}
      <ScrollView
        ref={scrollRef}
        testID={testID}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={CHIP_CAROUSEL.scrollThrottleMs}
        style={styles.scroll}
        contentContainerStyle={styles.options}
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
        {options.map(({ value, label }) => (
          <View
            key={value}
            onLayout={(event) => rememberSelected(value, event)}
          >
            <Chip
              label={label}
              role="radio"
              isSelected={value === selectedValue}
              onPress={() => onChange(value)}
            />
          </View>
        ))}
      </ScrollView>
      {isScrollable ? (
        <IconButton
          icon="next"
          accessibilityLabel={nextLabel}
          isDisabled={offset >= maxOffset - CHIP_CAROUSEL.edgeTolerance}
          onPress={() => scrollBy(1)}
        />
      ) : null}
    </View>
  )
}
