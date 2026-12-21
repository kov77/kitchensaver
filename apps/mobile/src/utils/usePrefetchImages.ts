import { Image } from 'expo-image'
import { useEffect } from 'react'

const URL_SEPARATOR = '\n'

export function usePrefetchImages(urls: readonly string[]) {
  const key = urls.join(URL_SEPARATOR)

  useEffect(() => {
    if (key === '') return
    void Image.prefetch(key.split(URL_SEPARATOR), 'memory-disk')
  }, [key])
}
