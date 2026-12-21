import { render, screen } from '@testing-library/react-native'

import { Text } from '@/components/atoms/Text'

import { FoodWithThumbnail } from './FoodWithThumbnail'

describe('FoodWithThumbnail', () => {
  it('shows the picture next to the text', async () => {
    await render(
      <FoodWithThumbnail
        images={[
          {
            url: 'https://images.example.test/a.webp',
            width: 288,
            height: 288,
          },
        ]}
      >
        <Text variant="body">Asparagus: 200 g</Text>
      </FoodWithThumbnail>,
    )

    expect(screen.getByTestId('catalog-image')).toBeTruthy()
    expect(screen.getByText('Asparagus: 200 g')).toBeTruthy()
  })

  it('keeps the space of the picture when there is none', async () => {
    await render(
      <FoodWithThumbnail images={[]}>
        <Text variant="body">Rice</Text>
      </FoodWithThumbnail>,
    )

    expect(screen.getByTestId('catalog-image-placeholder')).toBeTruthy()
    expect(screen.getByText('Rice')).toBeTruthy()
  })
})
