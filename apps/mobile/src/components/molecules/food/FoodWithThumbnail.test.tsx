import { fireEvent, render, screen } from '@testing-library/react-native'

import { Text } from '@/components/atoms/Text'

import { FoodWithThumbnail } from './FoodWithThumbnail'

describe('FoodWithThumbnail', () => {
  it('shows the picture next to the text and keeps it out of the screen reader', async () => {
    await render(
      <FoodWithThumbnail foodKey="food:asparagus" form="RAW" revision={1}>
        <Text variant="body">Asparagus: 200 g</Text>
      </FoodWithThumbnail>,
    )

    const thumbnail = screen.getByTestId('food-thumbnail')
    expect(thumbnail.props.accessible).toBe(false)
    expect(thumbnail.props.importantForAccessibility).toBe('no')
    expect(screen.getByText('Asparagus: 200 g')).toBeTruthy()
  })

  it('keeps the same space and the text when there is no picture', async () => {
    await render(
      <FoodWithThumbnail foodKey="food:rice-white-raw" form="COOKED">
        <Text variant="body">Rice</Text>
      </FoodWithThumbnail>,
    )

    expect(screen.getByTestId('food-thumbnail-placeholder')).toBeTruthy()
    expect(screen.queryByTestId('food-thumbnail')).toBeNull()
    expect(screen.getByText('Rice')).toBeTruthy()
  })

  it('falls back to the empty space when the picture cannot be shown', async () => {
    await render(
      <FoodWithThumbnail foodKey="food:asparagus" form="RAW">
        <Text variant="body">Asparagus</Text>
      </FoodWithThumbnail>,
    )

    await fireEvent(screen.getByTestId('food-thumbnail'), 'error')

    expect(screen.getByTestId('food-thumbnail-placeholder')).toBeTruthy()
    expect(screen.getByText('Asparagus')).toBeTruthy()
  })
})
