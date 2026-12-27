import { useMessages } from '@aster/i18n/metrics'
import { Menu, MenuItem, useOpening, type MenuProps } from '@aster/ui'
import { useState } from 'react'
import { DeleteDialog } from './confirm'
import type { MetricBoard, MetricsApi } from './data/api'
import { useBoardWrites } from './data/writes'
import { NameDialog } from './name-dialog'

export function BoardMenu({
  api,
  projectId,
  board,
  onRemoved,
}: {
  api: MetricsApi
  projectId: string
  board: MetricBoard
  onRemoved: () => void
}) {
  const t = useMessages()
  const [trigger] = useState<NonNullable<MenuProps['triggerRef']>>({
    current: null,
  })
  const { now, start } = useOpening<{
    action: 'rename' | 'remove'
    board: MetricBoard
  }>()
  const { saveBoard } = useBoardWrites(api, projectId, board.id)
  const label = t('mbActions')

  async function rename(name: string, base: MetricBoard | undefined) {
    if (!base) return
    const answer = await saveBoard(base, name)
    if (!answer) return
    if (answer.current) return answer.current
    return typeof answer.saved === 'string' ? answer.saved : (true as const)
  }

  async function remove(target: MetricBoard) {
    const answer = await saveBoard(target)
    if (answer && typeof answer.saved !== 'object')
      return { saved: answer.saved, current: answer.current }
    return undefined
  }

  return (
    <>
      <Menu
        align="end"
        label={label}
        triggerRef={trigger}
        trigger={{ iconOnly: true, icon: 'Ellipsis', label }}
      >
        {board.canEdit && (
          <MenuItem
            onSelect={() => {
              start({ action: 'rename', board }, trigger)
            }}
          >
            {t('mbRename')}
          </MenuItem>
        )}
        {board.canDelete && (
          <MenuItem
            tone="destructive"
            onSelect={() => {
              start({ action: 'remove', board }, trigger)
            }}
          >
            {t('mbDelete')}
          </MenuItem>
        )}
      </Menu>
      {now?.value.action === 'rename' && board.canEdit && (
        <NameDialog
          key={now.number}
          opening={now}
          title={t('mbRename')}
          description={now.value.board.name}
          board={now.value.board}
          submit={t('composerSave')}
          save={rename}
        />
      )}
      {now?.value.action === 'remove' && board.canDelete && (
        <DeleteDialog
          key={now.number}
          opening={now}
          title={t('mbDeleteBoard')}
          item={now.value.board}
          onRemoved={onRemoved}
          remove={remove}
        />
      )}
    </>
  )
}
