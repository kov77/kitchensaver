import {
  QueryClient,
  QueryClientProvider,
  type QueryObserverOptions,
} from '@tanstack/react-query'
import { render } from '@testing-library/react-native'
import type { ReactElement } from 'react'

export function createTestQueryClient(
  queryOptions: Pick<QueryObserverOptions, 'retry'> = {},
) {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, ...queryOptions },
      mutations: { gcTime: Infinity },
    },
  })
}

export function renderWithQuery(
  ui: ReactElement,
  queryClient = createTestQueryClient(),
) {
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  )
}
