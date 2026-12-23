import { useTranslation } from 'react-i18next'

import { useUpdatePerson } from '@/api/queries/useUpdatePerson'
import type { PersonDetail } from '@/api/types'
import { IconButton } from '@/components/atoms/IconButton'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { ProfileForm } from '@/components/organisms/ProfileForm'
import { parseIsoDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { useOpen } from '@/utils/useOpen'

type EditProfileProps = {
  person: PersonDetail
  isDisabled: boolean
}

export function EditProfile({
  person: { id, name, dateOfBirth },
  isDisabled,
}: EditProfileProps) {
  const { t } = useTranslation('person')
  const [isEditing, { open, close }] = useOpen()
  const { mutate: updatePerson, error, isPending, reset } = useUpdatePerson(id)

  const stopEditing = () => {
    reset()
    close()
  }

  return (
    <>
      <IconButton
        icon="edit"
        accessibilityLabel={t('profile-edit')}
        isDisabled={isDisabled}
        onPress={open}
      />
      {isEditing ? (
        <BottomSheet
          title={t('profile-edit')}
          closeLabel={t('cancel')}
          isBusy={isPending}
          onClose={stopEditing}
        >
          <ProfileForm
            initialValues={{ name, dateOfBirth: parseIsoDate(dateOfBirth) }}
            submitLabel={t('save')}
            isSubmitting={isPending}
            errorMessage={error ? getErrorMessage(error) : null}
            onSubmit={(values) =>
              updatePerson(values, { onSuccess: stopEditing })
            }
          />
        </BottomSheet>
      ) : null}
    </>
  )
}
