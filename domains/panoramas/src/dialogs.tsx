import { useMessages } from '@aster/i18n/panoramas'
import { defer } from '@aster/platform'
import { ConfirmDialog } from '@aster/ui'
import { useState } from 'react'
import type { EditView, NewView, PanoramaView, Refusal } from './data/api'
import { commands, mayManage, type Context, type Dialog } from './context'
import { Later, Loading } from './loading'
import { useRefusal } from './texts'
import { useChanges } from './data/changes'

async function loadEditor() {
  return (await import('./edit/dialog')).EditDialog
}
async function loadAccess() {
  return (await import('./access/dialog')).AccessDialog
}
const editor = defer(loadEditor)
const access = defer(loadAccess)

export function ViewDialog({
  context,
  dialog,
  current,
}: {
  readonly context: Context
  readonly dialog: Dialog
  readonly current: PanoramaView | undefined
}) {
  const { api, spaces, projects, linkTo, back } = context
  const { value: command, onClose, onClosed, open, returnFocus } = dialog
  const { view } = command
  const { submit, reload } = useChanges(api, view)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Refusal>()
  const t = useMessages()
  const explain = useRefusal()
  function send(change: Parameters<typeof submit>[0]) {
    if (pending) return
    setPending(true)
    setError(undefined)
    submit(change, (result) => {
      setPending(false)
      if (typeof result === 'string') {
        setError(result)
        return
      }
      onClose()
      if (!view && result) linkTo(result.id).onFollow()
      if (change.kind === 'delete') back.onFollow()
    })
  }
  function saveChanges(input: NewView | EditView) {
    send({ kind: commands.edit, input })
  }
  const problem = error && explain(error)
  if (command.kind === 'access')
    return current && mayManage(current) ? (
      <Later part={access}>
        {(Access) => <Access api={api} view={current} dialog={dialog} />}
      </Later>
    ) : null
  if (command.kind === 'edit') {
    if (spaces.state !== 'ready') return <Loading answer={spaces} />
    if (projects.state !== 'ready') return <Loading answer={projects} />
    return (
      <Later part={editor}>
        {(Edit) => (
          <Edit
            api={api}
            spaces={spaces.value}
            projects={projects.value}
            view={view}
            current={current}
            pending={pending}
            stale={error === 'stale'}
            onRetry={reload}
            error={problem}
            onSave={saveChanges}
            open={open}
            returnFocus={returnFocus}
            onClose={onClose}
            onClosed={onClosed}
          />
        )}
      </Later>
    )
  }
  const original = command.view
  const stale =
    !current || original.revision !== current.revision || error === 'stale'
  const blocked =
    stale || (command.kind === 'remove' ? !current.canEdit : !current.canDelete)
  const detail =
    command.kind === 'remove' ? t('panoRemoveDetail') : t('panoDeleteDetail')
  return (
    <ConfirmDialog
      open={open}
      returnFocus={returnFocus}
      onClosed={onClosed}
      onOpenChange={onClose}
      tone={commands.tone}
      title={
        command.kind === 'remove'
          ? command.title === undefined
            ? t('panoRemoveItems', { count: command.places.length })
            : t('panoRemoveItem', { name: command.title })
          : t('panoDelete', { name: original.name })
      }
      description={
        stale && current && current.revision !== original.revision
          ? t('panoCurrent', { name: current.name })
          : detail
      }
      pending={pending ? t('memberSaving') : undefined}
      error={problem ?? (blocked ? t('panoStale') : undefined)}
      blocked={blocked}
      confirmLabel={t(
        command.kind === 'remove' ? 'panoGridRemoveItem' : 'recycleMove',
      )}
      cancelLabel={t('stepCancel')}
      onConfirm={() => {
        if (blocked) return
        if (command.kind === 'remove')
          send({ kind: commands.remove, places: command.places })
        else send({ kind: commands.delete })
      }}
    />
  )
}
