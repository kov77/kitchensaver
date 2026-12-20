import { Tabs } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { styles } from './AppTabs.styles'

export function AppTabs() {
  const { t } = useTranslation()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarIcon: () => null,
        tabBarIconStyle: styles.hiddenIcon,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarStyle: styles.bar,
        tabBarActiveTintColor: styles.active.color,
        tabBarInactiveTintColor: styles.inactive.color,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs-plans') }} />
      <Tabs.Screen name="shopping" options={{ title: t('tabs-shopping') }} />
      <Tabs.Screen name="favorites" options={{ title: t('tabs-favorites') }} />
      <Tabs.Screen name="people" options={{ title: t('tabs-people') }} />
      <Tabs.Screen name="plans" options={{ href: null }} />
    </Tabs>
  )
}
