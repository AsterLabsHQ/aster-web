import { useMessages } from '@aster/i18n/bulk'
import {
  ActionList,
  Button,
  Checkbox,
  ErrorMessage,
  Inline,
  Stack,
  useOpening,
  type ActionListProps,
  type ButtonProps,
} from '@aster/ui'
import { useRef, useState } from 'react'
import { PartLoader } from '../part-loader'
import { selections } from '../records/registry'
import type { Operations, TargetItem } from './context'
import { useBatches } from './jobs/watch'
import type { SelectionCommand } from './registry'

type Props = {
  api: Operations
  projectId: string
  configRevision: number
  source: 'archived' | 'deleted'
  items: readonly TargetItem[]
  list: ActionListProps
  refresh: () => Promise<readonly TargetItem[]>
}

type Trigger = NonNullable<ButtonProps['triggerRef']>
function Action({
  command,
  disabled,
  open,
}: {
  command: SelectionCommand
  disabled: boolean
  open: (trigger: Trigger) => void
}) {
  const trigger = useRef<Trigger['current']>(null)
  const t = useMessages()
  return (
    <Button
      icon={command.icon}
      disabled={disabled}
      triggerRef={trigger}
      onClick={() => {
        open(trigger)
      }}
    >
      {t(command.text)}
    </Button>
  )
}

export function ArchiveSelection({
  api,
  projectId,
  configRevision,
  source,
  items,
  list,
  refresh,
}: Props) {
  const t = useMessages()
  const history =
    useRef<NonNullable<ButtonProps['triggerRef']>['current']>(null)
  const [picked, choose] = useState<ReadonlySet<string>>(new Set())
  function select(ids: readonly string[]) {
    choose(new Set(ids))
  }
  const jobs = useBatches({
    api: api.bulk,
    projectId,
    watch: api.watch,
    linkTo: api.linkTo,
    focus: history,
    select: source === 'archived' ? select : undefined,
    name: (id) => items.find((item) => item.id === id)?.title,
  })
  const [fresh, setFresh] = useState<{
    opening: number
    items: readonly TargetItem[]
  }>()
  const { start, now } = useOpening<{
    command: SelectionCommand
    targets: readonly TargetItem[]
  }>()
  const targets = items.filter((item) => picked.has(item.id))
  const mismatch = targets.length !== picked.size
  const rows = list.rows.map((row) => ({
    ...row,
    mark: (
      <Checkbox
        label={t('bulkSelect', { name: row.name })}
        labelHidden
        checked={picked.has(row.id)}
        onCheckedChange={(checked) => {
          const next = new Set(picked)
          if (checked) next.add(row.id)
          else next.delete(row.id)
          choose(next)
        }}
      />
    ),
  }))
  function clear() {
    select([])
  }
  function dialog() {
    if (!now) return
    const { command, targets } = now.value
    if (command.group !== 'lifecycle') return
    const opening = now.number
    const selected = fresh?.opening === opening ? fresh.items : targets
    async function reload() {
      const loaded = await refresh()
      const next = loaded.filter((row) => picked.has(row.id))
      if (next.length !== picked.size) return false
      setFresh({ opening, items: next })
      return true
    }
    return (
      <PartLoader
        key={now.number}
        part={command.dialog}
        context={{
          mode: command.id,
          title: t(command.text),
          items: selected,
          deleted: source === 'deleted',
          api,
          projectId,
          configRevision,
          open: now.open,
          returnFocus: now.returnFocus,
          onClose: now.onClose,
          onClosed: () => {
            setFresh((current) =>
              current?.opening === opening ? undefined : current,
            )
            now.onClosed()
          },
          reload,
          start: jobs.start,
          onSuccess: () => {
            clear()
            now.closeTo(history)
          },
        }}
      />
    )
  }
  return (
    <Stack className="gap-3">
      <Inline className="items-center gap-2">
        {items.length > 0 && (
          <Checkbox
            label={t('bulkLoaded')}
            checked={
              picked.size === 0
                ? false
                : targets.length === items.length
                  ? true
                  : 'indeterminate'
            }
            onCheckedChange={(checked) => {
              choose(new Set(checked ? items.map((item) => item.id) : []))
            }}
          />
        )}
        <Button icon="Clock" triggerRef={history} onClick={jobs.inspect}>
          {t('jobHistory')}
        </Button>
      </Inline>
      {picked.size > 0 && (
        <Inline className="items-center gap-2">
          {t('bulkCount', { count: picked.size })}
          {selections
            .filter((command) => command.offered({ source }))
            .map((command) => (
              <Action
                key={command.id}
                command={command}
                disabled={mismatch}
                open={(trigger) => {
                  setFresh(undefined)
                  start({ command, targets }, trigger)
                }}
              />
            ))}
          <Button onClick={clear}>{t('bulkClearSelection')}</Button>
        </Inline>
      )}
      {mismatch && <ErrorMessage>{t('bulkChangedElsewhere')}</ErrorMessage>}
      <ActionList
        label={list.label}
        empty={list.empty}
        rows={rows}
        footer={list.footer}
      />
      {dialog()}
    </Stack>
  )
}
