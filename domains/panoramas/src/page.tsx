import { useMessages } from '@aster/i18n/panoramas'
import { defer, useAnswer, useKept, useRefreshOf } from '@aster/platform'
import {
  EmptyState,
  Menu,
  MenuItem,
  PageHeader,
  PlaceLink,
  useListFocus,
  useOpening,
  type MenuProps,
} from '@aster/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import type { PanoramaView, Place } from './data/api'
import {
  commands,
  mayManage,
  mayRemove,
  type Command,
  type Context,
  type ItemDrawer,
} from './context'
import { ViewDialog } from './dialogs'
import { Later, Loading } from './loading'
import { identity, viewReading } from './data/readings'
import { useRefusal } from './texts'

async function loadTable() {
  return (await import('./views/table')).PanoramaTable
}
const table = defer(loadTable)

function Actions({
  view,
  choose,
}: {
  view: PanoramaView
  choose: ReturnType<typeof useOpening<Command>>['start']
}) {
  const t = useMessages()
  const opener = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  const label = t('panoMore')
  if (!view.canEdit && !view.canDelete && !mayManage(view)) return null
  return (
    <Menu
      label={label}
      triggerRef={opener}
      trigger={{ label, iconOnly: true, icon: commands.menu }}
    >
      {view.canEdit && (
        <MenuItem
          onSelect={() => {
            choose({ kind: commands.edit, view }, opener)
          }}
        >
          {t('panoEditTitle')}
        </MenuItem>
      )}
      {mayManage(view) && (
        <MenuItem
          onSelect={() => {
            choose({ kind: commands.access, view }, opener)
          }}
        >
          {t('panoAccess')}
        </MenuItem>
      )}
      {view.canDelete && (
        <MenuItem
          tone={commands.tone}
          onSelect={() => {
            choose({ kind: commands.delete, view }, opener)
          }}
        >
          {t('recycleMove')}
        </MenuItem>
      )}
    </Menu>
  )
}
type Props = ItemDrawer & { readonly context: Context; readonly id: string }

function allowed(command: Command, view: PanoramaView) {
  switch (command.kind) {
    case 'access':
      return mayManage(view)
    case 'edit':
      return view.canEdit
    case 'remove':
      return mayRemove(view)
    case 'delete':
      return view.canDelete
  }
}
function same(a: Place | undefined, b: Place) {
  return a?.projectId === b.projectId && a.recordId === b.recordId
}
export function PanoramaPage({
  id,
  context,
  opened,
  onOpen,
  renderItem,
}: Props) {
  const { api, onTitle, back } = context
  const t = useMessages()
  const reason = useRefusal()
  const { now, start } = useOpening<Command>()
  const { ref, attach } = useListFocus()
  const [last, setLast] = useState(opened)
  const [focusRequest, focus] = useState<object>()
  if (opened && !same(last, opened)) setLast(opened)
  const reading = viewReading(api, id)
  const answer = useAnswer({ ...reading, select: identity })
  const kept = useKept(reading)
  const refresh = useRefreshOf()
  const view =
    answer.state === 'ready' && typeof answer.value !== 'string'
      ? answer.value
      : undefined
  const title = view?.name ?? t('panoTitle')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  function refreshRows() {
    void refresh({ kind: 'window', name: ['panorama', id] })
  }
  function retry() {
    void kept.refresh()
  }
  const hidden =
    answer.state === 'ready' &&
    (answer.value === 'gone' || answer.value === 'forbidden')
  if (now && (hidden || (view && !allowed(now.value, view)))) now.onClosed()
  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            <PlaceLink to={back}>{t('panoAll')}</PlaceLink>
            {view && <Actions view={view} choose={start} />}
          </>
        }
      />
      {answer.state !== 'ready' ? (
        <Loading answer={answer} />
      ) : typeof answer.value === 'string' ? (
        <EmptyState
          level={2}
          icon={commands.alert}
          title={reason(answer.value)}
          description={hidden ? t('placeGoneDetail') : undefined}
          action={{ label: t('drawerRetry'), onClick: retry }}
        />
      ) : null}
      {view && (
        <Later part={table}>
          {(Table) => (
            <Table
              api={api}
              view={view}
              opened={opened}
              focusRef={attach}
              onOpen={(place) => {
                focus({})
                onOpen(place)
              }}
              onRemove={(row) => {
                if (mayRemove(view))
                  start(
                    {
                      kind: commands.remove,
                      view,
                      title: row.record.title,
                      place: {
                        projectId: row.project.id,
                        recordId: row.record.id,
                      },
                    },
                    ref,
                  )
              }}
              onRefresh={retry}
            />
          )}
        </Later>
      )}
      {view &&
        last &&
        renderItem({
          open: opened !== undefined,
          place: last,
          focusRequest,
          returnFocus: ref,
          onClose: () => {
            onOpen(undefined)
          },
          onChanged: refreshRows,
        })}
      {now && !hidden && (
        <ViewDialog
          key={now.number}
          dialog={now}
          context={context}
          current={view}
        />
      )}
    </>
  )
}
