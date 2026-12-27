import { useMessages } from '@aster/i18n/identity-settings'
import { Button, PageHeader, type ReturnFocus } from '@aster/ui'

export function DirectoryHeader({
  ready,
  onAdd,
  onInvite,
}: {
  ready: boolean
  onAdd: (opener: ReturnFocus) => void
  onInvite: (opener: ReturnFocus) => void
}) {
  const t = useMessages()
  return (
    <PageHeader
      title={t('directory')}
      actions={
        ready && (
          <>
            <Button
              variant="outline"
              onClick={({ currentTarget }) => {
                onInvite({ current: currentTarget })
              }}
            >
              {t('directoryInvitePeople')}
            </Button>
            <Button
              icon="Plus"
              variant="primary"
              onClick={({ currentTarget }) => {
                onAdd({ current: currentTarget })
              }}
            >
              {t('directoryAdd')}
            </Button>
          </>
        )
      }
    />
  )
}
