import { useMessages } from '@aster/i18n/spaces'
import { useOnScreen, useRefresh } from '@aster/platform'
import { ConfirmDialog, type ConfirmDialogProps } from '@aster/ui'
import { useState } from 'react'
import type { Project } from '../data/places'
import type { RecycleBinApi, RecycleRefusal } from '../data/recycle-bin'
import type { Places } from '../places'
import { recycleRefusalText } from '../recycle-texts'
import { useRecycled } from '../use-recycled'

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
  const { announceMoved, announceNotMoved } = useRecycled(places.api)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<RecycleRefusal>()
  async function confirm() {
    setPending(true)
    setRefusal(undefined)
    const result = await api.recycleProject(project.id)
    if (typeof result === 'string') {
      if (!isOnScreen()) announceNotMoved(project.name, result)
      setRefusal(result)
      setPending(false)
      if (result === 'forbidden' || result === 'gone') void refresh()
      return
    }
    announceMoved(result, {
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
