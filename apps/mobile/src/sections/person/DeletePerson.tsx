import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { FormMessage } from '@/components/molecules/FormMessage'
import { PersonRemovalDialog } from '@/components/organisms/PersonRemovalDialog'
import type { PersonRemoval } from '@/core/usePersonRemoval'
import { getErrorMessage } from '@/utils/errors'

type DeletePersonProps = {
  removal: PersonRemoval
  onRemoved: () => void
}

export function DeletePerson({
  removal: { preview, isBusy, isRemoving, error, ask, cancel, confirm },
  onRemoved,
}: DeletePersonProps) {
  const { t } = useTranslation('person')

  return (
    <>
      {error ? <FormMessage message={getErrorMessage(error)} /> : null}
      <Button
        title={t('delete-button')}
        variant="danger"
        isLoading={isBusy}
        onPress={ask}
      />
      {preview ? (
        <PersonRemovalDialog
          name={preview.name}
          isLastProfile={preview.isLastProfile}
          plans={preview.plans}
          isRemoving={isRemoving}
          onConfirm={() => confirm(onRemoved)}
          onCancel={cancel}
        />
      ) : null}
    </>
  )
}
