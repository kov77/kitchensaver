import { useTranslation } from 'react-i18next'

import type { PersonListItem } from '@/api/types'
import { FormMessage } from '@/components/molecules/FormMessage'
import { PersonRemovalDialog } from '@/components/organisms/PersonRemovalDialog'
import { usePersonRemoval } from '@/core/usePersonRemoval'
import { showToast } from '@/core/toast/toastStore'
import { getErrorMessage } from '@/utils/errors'

import { PersonCard } from './PersonCard'

type PersonRowProps = {
  person: PersonListItem
  onOpen: () => void
}

export function PersonRow({ person, onOpen }: PersonRowProps) {
  const { t } = useTranslation('people')
  const { preview, isBusy, isRemoving, error, ask, cancel, confirm } =
    usePersonRemoval(person.id)

  return (
    <>
      <PersonCard
        person={person}
        isBusy={isBusy}
        onPress={onOpen}
        onDelete={ask}
      />
      {error ? <FormMessage message={getErrorMessage(error)} /> : null}
      {preview ? (
        <PersonRemovalDialog
          name={preview.name}
          isLastProfile={preview.isLastProfile}
          plans={preview.plans}
          isRemoving={isRemoving}
          onConfirm={() =>
            confirm(() =>
              showToast({ message: t('deleted', { name: person.name }) }),
            )
          }
          onCancel={cancel}
        />
      ) : null}
    </>
  )
}
