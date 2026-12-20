import type Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps } from 'react'

type IconName = ComponentProps<typeof Ionicons>['name']

export const TAB_ICONS = {
  index: { active: 'calendar', inactive: 'calendar-outline' },
  shopping: { active: 'cart', inactive: 'cart-outline' },
  favorites: { active: 'heart', inactive: 'heart-outline' },
  people: { active: 'people', inactive: 'people-outline' },
} as const satisfies Record<string, { active: IconName; inactive: IconName }>
