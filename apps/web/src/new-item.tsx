import { useMessages } from '@aster/i18n/web'
import { Button, useToast } from '@aster/ui'
import { useEffect, useState, type ComponentProps } from 'react'
import type { Api } from './composition'
import { part } from './part'
import type { Project, Surroundings } from './surroundings'

const bring = async () => (await import('./create')).NewItemDialog
const Later = part(bring)
type NewItemProps = ComponentProps<Awaited<ReturnType<typeof bring>>>

// The dialog for a new item. It loads before somebody asks for it.
export function NewItemPart({
  api,
  onOpenItem,
  onCreated,
  ...item
}: Omit<NewItemProps, 'server' | 'onCreated'> & {
  api: Api
  onOpenItem: (id: string) => void
  // After each one, also while the dialog stays for another.
  onCreated?: (() => void) | undefined
}) {
  const t = useMessages()
  const { show } = useToast()
  const [used, setUsed] = useState(false)
  if (item.open && !used) setUsed(true)
  useEffect(() => {
    // Opening it says when it failed.
    bring().catch(() => undefined)
  }, [])
  if (!used) return null
  return (
    <Later waiting={null}>
      {(NewItemDialog) => (
        <NewItemDialog
          server={api.server}
          projectId={item.projectId}
          types={item.types}
          me={item.me}
          open={item.open}
          day={item.day}
          preset={item.preset}
          calendarFields={item.calendarFields}
          returnFocus={item.returnFocus}
          onClose={item.onClose}
          onCreated={({ id, displayCode, title }, stays) => {
            onCreated?.()
            if (stays) return
            show({
              tone: 'success',
              title: t('createDone', {
                item: [displayCode, title].filter(Boolean).join(' '),
              }),
              action: {
                label: t('createOpen'),
                onSelect: () => {
                  onOpenItem(id)
                },
              },
            })
          }}
        />
      )}
    </Later>
  )
}

// The button for a new item on the page of a project. Without the right to it there is none.
export function NewItem({
  places,
  api,
  me,
  workspace: { project, role, types, modules },
  label,
  onCreated,
}: {
  places: Surroundings['places']
  api: Api
  me: string
  workspace: Project
  label?: string
  onCreated?: () => void
}) {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  // Not every browser gives a button the focus when somebody clicks on it.
  const [opener, setOpener] = useState<NewItemProps['returnFocus']>()
  // Nobody would find an item of a type that has no module.
  const [first, ...others] = types.filter(({ id }) =>
    modules.some(({ typeId, hidden }) => typeId === id && hidden !== true),
  )
  if (role === 'viewer' || !first) return null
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
        {label ?? t('itemsNew')}
      </Button>
      <NewItemPart
        api={api}
        projectId={project.id}
        types={[first, ...others]}
        me={me}
        open={open}
        returnFocus={opener}
        onCreated={onCreated}
        onClose={() => {
          setOpen(false)
        }}
        onOpenItem={(id) => {
          places.links.record(project.spaceId, project.id, id).onFollow()
        }}
      />
    </>
  )
}
