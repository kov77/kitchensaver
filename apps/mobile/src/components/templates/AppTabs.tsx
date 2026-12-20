import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import type { ColorValue } from 'react-native'
import { useTranslation } from 'react-i18next'

import { styles } from './AppTabs.styles'
import { TAB_ICONS } from './constants'

type TabName = keyof typeof TAB_ICONS

function tabIcon(name: TabName) {
  const { active, inactive } = TAB_ICONS[name]
  return function TabIcon({
    focused,
    color,
    size,
  }: {
    focused: boolean
    color: ColorValue
    size: number
  }) {
    return (
      <Ionicons
        name={focused ? active : inactive}
        size={size}
        color={typeof color === 'string' ? color : undefined}
      />
    )
  }
}

export function AppTabs() {
  const { t } = useTranslation()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarStyle: styles.bar,
        tabBarActiveTintColor: styles.active.color,
        tabBarInactiveTintColor: styles.inactive.color,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tabs-plans'), tabBarIcon: tabIcon('index') }}
      />
      <Tabs.Screen
        name="shopping"
        options={{ title: t('tabs-shopping'), tabBarIcon: tabIcon('shopping') }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: t('tabs-favorites'),
          tabBarIcon: tabIcon('favorites'),
        }}
      />
      <Tabs.Screen
        name="people"
        options={{ title: t('tabs-people'), tabBarIcon: tabIcon('people') }}
      />
      <Tabs.Screen name="plans" options={{ href: null }} />
    </Tabs>
  )
}
