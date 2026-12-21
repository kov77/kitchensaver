import { renderHook } from '@testing-library/react-native'
import { Image } from 'expo-image'

import { usePrefetchImages } from './usePrefetchImages'

jest.mock('expo-image', () => ({
  Image: { prefetch: jest.fn().mockResolvedValue(true) },
}))

beforeEach(() => {
  jest.clearAllMocks()
})

describe('usePrefetchImages', () => {
  it('loads the pictures into the memory and disk cache once', async () => {
    const urls = ['https://images.example.test/a.webp']
    const { rerender } = await renderHook(
      ({ list }: { list: string[] }) => usePrefetchImages(list),
      { initialProps: { list: urls } },
    )

    await rerender({ list: [...urls] })

    expect(Image.prefetch).toHaveBeenCalledTimes(1)
    expect(Image.prefetch).toHaveBeenCalledWith(urls, 'memory-disk')
  })

  it('asks for nothing without pictures', async () => {
    await renderHook(() => usePrefetchImages([]))

    expect(Image.prefetch).not.toHaveBeenCalled()
  })
})
