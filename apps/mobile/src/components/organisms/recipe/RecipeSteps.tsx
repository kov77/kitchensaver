import { useRef, useState } from 'react'
import { ScrollView, View, type ScrollViewInstance } from 'react-native'
import { useTranslation } from 'react-i18next'

import { IconButton } from '@/components/atoms/IconButton'
import { Illustration } from '@/components/atoms/Illustration'
import { Text } from '@/components/atoms/Text'
import { SectionCard } from '@/components/molecules/SectionCard'
import type { RecipeIngredient, RecipeStep } from '@/core/types'

import { STEP_PHASE_ILLUSTRATIONS, STEP_PHASE_LABEL_KEYS } from './constants'
import { styles } from './RecipeSteps.styles'

type RecipeStepsProps = {
  steps: readonly RecipeStep[]
  ingredients: readonly RecipeIngredient[]
}

export function RecipeSteps({ steps, ingredients }: RecipeStepsProps) {
  const { t } = useTranslation('cook')
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [pageWidth, setPageWidth] = useState(0)
  const [chosen, setChosen] = useState(0)
  const lastIndex = Math.max(steps.length - 1, 0)
  const current = Math.min(chosen, lastIndex)

  const goTo = (index: number) => {
    setChosen(index)
    scrollRef.current?.scrollTo({ x: index * pageWidth, animated: true })
  }

  return (
    <SectionCard title={t('steps-title')}>
      <ScrollView
        ref={scrollRef}
        testID="recipe-steps"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={({ nativeEvent: { layout } }) => {
          setPageWidth(layout.width)
          scrollRef.current?.scrollTo({
            x: current * layout.width,
            animated: false,
          })
        }}
        onMomentumScrollEnd={({ nativeEvent }) => {
          if (pageWidth > 0) {
            setChosen(Math.round(nativeEvent.contentOffset.x / pageWidth))
          }
        }}
      >
        {steps.map(
          (
            { n, phase, text, durationMinutes, attended, ingredientIds },
            index,
          ) => {
            const isCurrent = index === current
            const temperatures = ingredients.filter(
              ({ localId, safety }) =>
                safety && ingredientIds.includes(localId),
            )
            return (
              <View
                key={n}
                accessibilityElementsHidden={!isCurrent}
                importantForAccessibility={
                  isCurrent ? 'auto' : 'no-hide-descendants'
                }
                style={[styles.page, { width: pageWidth }]}
              >
                <View style={styles.heading}>
                  <Illustration name={STEP_PHASE_ILLUSTRATIONS[phase]} />
                  <View style={styles.headingText}>
                    <Text variant="label" color="textMuted">
                      {t('step-count', {
                        current: index + 1,
                        total: steps.length,
                      })}
                    </Text>
                    <Text variant="button">
                      {t(STEP_PHASE_LABEL_KEYS[phase])}
                    </Text>
                  </View>
                </View>
                <Text variant="body">{text}</Text>
                <Text variant="subtitle" color="textMuted">
                  {t('step-minutes', { minutes: durationMinutes })} ·{' '}
                  {attended ? t('step-attended') : t('step-unattended')}
                </Text>
                {temperatures.map(({ localId, name, safety }) => (
                  <Text key={localId} variant="subtitle" color="warning">
                    {t('step-temperature', {
                      name,
                      temp: safety?.minInternalTempF,
                    })}
                  </Text>
                ))}
              </View>
            )
          },
        )}
      </ScrollView>
      {steps.length > 1 ? (
        <View style={styles.controls}>
          <IconButton
            icon="previous"
            accessibilityLabel={t('step-previous')}
            isDisabled={current === 0}
            onPress={() => goTo(current - 1)}
          />
          <View style={styles.dots}>
            {steps.map(({ n }, index) => (
              <View
                key={n}
                style={[styles.dot, index === current && styles.dotCurrent]}
              />
            ))}
          </View>
          <IconButton
            icon="next"
            accessibilityLabel={t('step-next')}
            isDisabled={current === lastIndex}
            onPress={() => goTo(current + 1)}
          />
        </View>
      ) : null}
    </SectionCard>
  )
}
