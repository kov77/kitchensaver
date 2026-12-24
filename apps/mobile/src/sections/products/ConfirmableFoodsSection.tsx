import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ConfirmableFood } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { QueryContent } from '@/components/molecules/QueryContent'
import { TextField } from '@/components/molecules/TextField'

import { ConfirmableFoodCard } from './ConfirmableFoodCard'
import { styles } from './ProductCard.styles'
import { searchConfirmableFoods } from './utils'

type ConfirmableFoodsSectionProps = {
  query: UseQueryResult<{ items: ConfirmableFood[] }>
  confirmedFoodKeys: ReadonlySet<string>
  onConfirm: (foodKey: string) => void
}

export function ConfirmableFoodsSection({
  query,
  confirmedFoodKeys,
  onConfirm,
}: ConfirmableFoodsSectionProps) {
  const { t } = useTranslation('products')
  const [search, setSearch] = useState('')

  return (
    <>
      <Text variant="button" accessibilityRole="header">
        {t('foods-title')}
      </Text>
      <TextField
        label={t('search-label')}
        hint={t('search-hint')}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <QueryContent
        query={query}
        failureMessage={t('failure')}
        retryLabel={t('retry')}
      >
        {({ items }) => {
          const found = searchConfirmableFoods(items, search, confirmedFoodKeys)
          if (found === null) return null
          if (found.length === 0) {
            return (
              <Text variant="body" color="textMuted">
                {t('foods-empty')}
              </Text>
            )
          }
          return (
            <View style={styles.list}>
              {found.map((food) => (
                <ConfirmableFoodCard
                  key={food.foodKey}
                  food={food}
                  onConfirm={() => onConfirm(food.foodKey)}
                />
              ))}
            </View>
          )
        }}
      </QueryContent>
    </>
  )
}
