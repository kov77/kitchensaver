import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { AppTabs } from './AppTabs'

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual('react-native')
  const Tabs = ({ children }: { children: ReactNode }) => children
  Tabs.Screen = ({
    name,
    options,
  }: {
    name: string
    options: { title: string }
  }) => (
    <MockText>
      {name}:{options.title}
    </MockText>
  )
  return { Tabs }
})

describe('AppTabs', () => {
  it('has the root screens, People first', async () => {
    await render(<AppTabs />)

    expect(
      screen.getAllByText(/:/).map((node) => node.props.children.join('')),
    ).toEqual(['index:People', 'plans:Plans', 'favorites:Favorites'])
  })
})
