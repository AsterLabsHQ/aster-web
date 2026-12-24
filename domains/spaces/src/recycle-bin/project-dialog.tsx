import { useMessages } from '@aster/i18n'
import { useOnScreen, useRefresh } from '@aster/platform'
import { ConfirmDialog, useToast, type ConfirmDialogProps } from '@aster/ui'
import { useState } from 'react'
import type { Project } from '../data/places'
import type { RecycleBinApi, RecycleRefusal } from '../data/recycle-bin'
import type { Places } from '../places'
import { recycleRefusalText, showMovedToast } from '../recycle-texts'

export function RecycleProjectDialog({
  places,
  api,
  project,
  open,
  returnFocus,
  onClose,
  onClosed,
}: {
  readonly places: Places
  readonly api: RecycleBinApi
  readonly project: Project
  readonly onClose: () => void
} & Pick<ConfirmDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { show } = useToast()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<RecycleRefusal>()
  async function confirm() {
    setPending(true)
    setRefusal(undefined)
    const result = await api.recycleProject(project.id)
    if (typeof result === 'string') {
      setRefusal(result)
      setPending(false)
      if (result === 'forbidden' || result === 'gone') void refresh()
      return
    }
    void refresh()
    showMovedToast({
      t,
      show,
      refresh,
      name: result.name,
      restore: () => api.restoreProject(result.id, result.revision),
      open: (item) => {
        places.links.project(item.spaceId, item.id).onFollow()
      },
    })
    if (!isOnScreen()) return
    onClose()
    places.links.space(project.spaceId).onFollow()
  }
  return (
    <ConfirmDialog
      tone="destructive"
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('recycleProjectTitle', { name: project.name })}
      description={t('recycleProjectConfirm')}
      confirmLabel={t('recycleMove')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('recycleMoving') : undefined}
      error={refusal && recycleRefusalText(t, refusal)}
      onConfirm={() => {
        void confirm()
      }}
    />
  )
}
