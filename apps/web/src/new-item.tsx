import { useMessages } from '@aster/i18n'
import type { Places, Workspace } from '@aster/spaces'
import { Button, useToast } from '@aster/ui'
import { Suspense, useEffect, useState } from 'react'
import type { Api } from './composition'
import { part } from './part'

const bring = async () => (await import('./create')).NewItemDialog
function dialogPart() {
  return part(bring, () => {
    NewItemDialog = dialogPart()
  })
}
let NewItemDialog = dialogPart()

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
  const [state, setState] = useState<'unused' | 'open' | 'closed'>('unused')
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
        onClick={() => {
          setState('open')
        }}
      >
        {t('itemsNew')}
      </Button>
      {state !== 'unused' && (
        <Suspense fallback={null}>
          <NewItemDialog
            api={api.records}
            projectId={project.id}
            types={[first, ...others]}
            me={me}
            open={state === 'open'}
            onClose={() => {
              setState('closed')
            }}
            onCreated={({ id, displayCode, title }) => {
              show({
                tone: 'success',
                title: t('createDone', {
                  item: [displayCode, title].filter(Boolean).join(' '),
                }),
                action: {
                  label: t('createOpen'),
                  onSelect: places.links.record(project.spaceId, project.id, id)
                    .onFollow,
                },
              })
            }}
          />
        </Suspense>
      )}
    </>
  )
}
