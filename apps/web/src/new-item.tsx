import { useMessages } from '@aster/i18n/web'
import type { Places, Workspace } from '@aster/spaces'
import { Button, useToast, type FormDialogProps } from '@aster/ui'
import { useEffect, useState } from 'react'
import type { Api } from './composition'
import { part } from './part'

const bring = async () => (await import('./create')).NewItemDialog
const Later = part(bring)

// Makes a new item in a project. Without the right to it there is no button.
export function NewItem({
  places,
  api,
  me,
  workspace: { project, role, types, modules },
}: {
  places: Places
  api: Api
  me: string
  workspace: Workspace
}) {
  const t = useMessages()
  const { show } = useToast()
  const [open, setOpen] = useState(false)
  // Not every browser gives a button the focus when somebody clicks on it.
  const [opener, setOpener] = useState<FormDialogProps['returnFocus']>()
  // Nobody would find an item of a type that has no module.
  const [first, ...others] = types.filter(({ id }) =>
    modules.some(({ typeId, hidden }) => typeId === id && hidden !== true),
  )
  const usable = role !== 'viewer' && first !== undefined
  useEffect(() => {
    // It is there before somebody presses the button. Opening it says when it failed.
    if (usable) bring().catch(() => undefined)
  }, [usable])
  if (!usable) return null
  return (
    <>
      <Button
        icon="Plus"
        variant="primary"
        onClick={(event) => {
          setOpener({ current: event.currentTarget })
          setOpen(true)
        }}
      >
        {t('itemsNew')}
      </Button>
      {opener && (
        <Later waiting={null}>
          {(NewItemDialog) => (
            <NewItemDialog
              server={api.server}
              projectId={project.id}
              types={[first, ...others]}
              me={me}
              open={open}
              returnFocus={opener}
              onClose={() => {
                setOpen(false)
              }}
              onCreated={({ id, displayCode, title }, stays) => {
                if (stays) return
                show({
                  tone: 'success',
                  title: t('createDone', {
                    item: [displayCode, title].filter(Boolean).join(' '),
                  }),
                  action: {
                    label: t('createOpen'),
                    onSelect: places.links.record(
                      project.spaceId,
                      project.id,
                      id,
                    ).onFollow,
                  },
                })
              }}
            />
          )}
        </Later>
      )}
    </>
  )
}
