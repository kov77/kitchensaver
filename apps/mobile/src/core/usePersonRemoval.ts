import { usePersonRemovalPreview } from '@/api/queries/usePersonRemovalPreview'
import { useRemovePerson } from '@/api/queries/useRemovePerson'
import { useOpen } from '@/utils/useOpen'

export function usePersonRemoval(personId: string) {
  const [isAsking, { open: ask, close: cancel }] = useOpen()
  const preview = usePersonRemovalPreview(personId, isAsking)
  const removal = useRemovePerson(personId)

  const confirm = (onRemoved: () => void) => {
    if (!preview.data) return
    cancel()
    removal.mutate(preview.data, { onSuccess: onRemoved })
  }

  return {
    preview: isAsking ? preview.data : undefined,
    isBusy: (isAsking && preview.isFetching) || removal.isPending,
    error: preview.error ?? removal.error,
    isRemoved: removal.isSuccess,
    ask: () => {
      removal.reset()
      ask()
    },
    cancel,
    confirm,
  }
}

export type PersonRemoval = ReturnType<typeof usePersonRemoval>
