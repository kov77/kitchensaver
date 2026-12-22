import { usePersonRemovalPreview } from '@/api/queries/usePersonRemovalPreview'
import { useRemovePerson } from '@/api/queries/useRemovePerson'
import { useOpen } from '@/utils/useOpen'

export function usePersonRemoval(personId: string) {
  const [isAsking, { open, close: cancel }] = useOpen()
  const preview = usePersonRemovalPreview(personId, isAsking)
  const removal = useRemovePerson(personId)

  const ask = () => {
    removal.reset()
    if (isAsking) {
      void preview.refetch()
      return
    }
    open()
  }

  const confirm = (onRemoved: () => void) => {
    if (!preview.data || removal.isPending) return
    void removal.mutateAsync(preview.data).then(() => {
      cancel()
      onRemoved()
    }, cancel)
  }

  return {
    preview: isAsking && !preview.isFetching ? preview.data : undefined,
    isBusy: (isAsking && preview.isFetching) || removal.isPending,
    isRemoving: removal.isPending,
    error: removal.error ?? (isAsking ? preview.error : null),
    isRemoved: removal.isSuccess,
    ask,
    cancel,
    confirm,
  }
}

export type PersonRemoval = ReturnType<typeof usePersonRemoval>
