import {
  Grid,
  type CellContent,
  type DisplayRow,
  type GridColumnWithoutDateRange,
  type GridProps,
  type GridCommonProps,
  type GridCellCommit,
  type GridCommit,
  type GridSkipped,
  createHistory,
  invertCells,
  type GridCellStatus,
  type GridCommitErrorContext,
} from '@aster/grid'
import { useMessages, type Message } from '@aster/i18n'
import { Button, Inline, Input, Scope, useListFocus } from '@aster/ui'
import { ViewFrame } from '@aster/ui/foundations'
import { ItemDrawer } from './item-drawer'
import { OpenedPanel } from './opened-panel'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, fn, waitFor, within } from 'storybook/test'
import { useCallback, useLayoutEffect, useState, type ReactNode } from 'react'
import { useDateColumns } from './date-examples'
import { usePickers } from './grid-pickers'
import { bulkActions, hiddenItem, useRowSelection } from './grid-selection'
import { countRender, storyRows } from './render-counts'
import {
  StoryLocale,
  useCountFormat,
  useRangeLabels,
  usePasteLabels,
  type Hue,
} from './story-locale'

type Example =
  | 'work-items'
  | 'detail'
  | 'detail-loading'
  | 'detail-failed'
  | 'opened'
  | 'grouped'
  | 'ranges'
  | 'bulk'
  | 'tree'
  | 'loading'
  | 'empty'
  | 'editable'
  | 'clipboard'
  | 'pickers'
  | 'dates'
type ServerChange = 'none' | 'update' | 'replace' | 'remove' | 'lock'
type Args = {
  example: Example
  serverChange?: ServerChange
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
  locale: 'en' | 'zh-CN'
  onOpenRow: (row: number) => void
  onRangeChange: (start: number, end: number) => void
  onColumnResize: (id: string, width: number) => void
}
type Translate = ReturnType<typeof useMessages>
type Option = { label: Message; hue: Hue }
type Cell = GridColumnWithoutDateRange<number>['cell']

const titles = [
  'gridPlan',
  'gridDashboard',
  'gridFilters',
  'gridDefaults',
  'gridSearch',
  'gridAccess',
  'gridInvite',
  'gridExpiry',
  'gridRoles',
  'gridReports',
  'gridExport',
  'gridCharts',
  'gridDigest',
  'gridLocales',
  'gridNumerals',
  'gridDatesTask',
  'gridTimezones',
  'gridShortcuts',
] as const

// Generate each row independently so jumping to a distant window is repeatable.
function sample(row: number, salt: number, limit: number) {
  const seed = Math.imul(row + 1, 0x45d9f3b) ^ Math.imul(salt, 0x9e3779b1)
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b)
  return ((mixed ^ (mixed >>> 16)) >>> 0) % limit
}

function pick<T>(values: readonly T[], index: number) {
  const value = values.at(index % values.length)
  if (value === undefined) throw new Error('GRID_FIXTURE_EMPTY')
  return value
}

const statuses = [
  { label: 'gridInProgress', hue: 'blue' },
  { label: 'gridReview', hue: 'purple' },
  { label: 'gridPlanned', hue: 'gray' },
  { label: 'gridDone', hue: 'green' },
  { label: 'gridBlocked', hue: 'orange' },
] as const satisfies readonly Option[]

function rowStatus(row: number) {
  return pick(statuses, sample(row, 3, statuses.length))
}
function item(row: number): DisplayRow<number> {
  return {
    kind: 'item',
    id: String(row),
    row,
    depth: 0,
    expandable: false,
    expanded: false,
  }
}

function treeItem(
  row: number,
  depth: number,
  expandable: boolean,
  expanded: boolean,
  posInSet: number,
  setSize: number,
): DisplayRow<number> {
  return {
    kind: 'item',
    id: String(row),
    row,
    depth,
    expandable,
    expanded,
    posInSet,
    setSize,
  }
}

function groupSize(size: number, filtered: boolean) {
  return filtered ? (size * 3) / 4 : size
}

function grouped(
  t: Translate,
  collapsed: ReadonlySet<string>,
  planned: number,
  filtered = false,
) {
  const rows: DisplayRow<number>[] = []
  for (const [first, size, label] of [
    [0, 4, 'gridInProgress'],
    [4, 8, 'gridReview'],
    [12, planned, 'gridPlanned'],
  ] as const) {
    const closed = collapsed.has(label)
    const count = groupSize(size, filtered)
    rows.push({
      kind: 'group',
      id: label,
      label: t(label),
      count,
      countLabel: t('gridItems', { count }),
      collapsed: closed,
    })
    if (!closed) {
      for (let n = first; n < first + size; n++)
        if (!filtered || !hiddenItem(n)) rows.push(item(n))
    }
  }
  return rows
}

function hierarchy(collapsed: ReadonlySet<string>) {
  const rows: DisplayRow<number>[] = []
  for (const [parent, end, position] of [
    [0, 5, 1],
    [5, 9, 2],
    [9, 13, 3],
    [13, 48, 4],
  ] as const) {
    const open = !collapsed.has(String(parent))
    rows.push(treeItem(parent, 0, true, open, position, 4))
    if (!open) continue
    const child = parent + 1
    const expanded = !collapsed.has(String(child))
    rows.push(treeItem(child, 1, true, expanded, 1, 2))
    if (expanded) {
      for (let n = child + 1; n < end - 1; n++)
        rows.push(treeItem(n, 2, false, false, n - child, end - child - 2))
    }
    rows.push(treeItem(end - 1, 1, false, false, 2, 2))
  }
  return rows
}

function fixtureColumns(
  t: Translate,
  example: Example,
  title: (row: number) => string,
  record: (row: number) => string,
  onOpen: (row: number) => void,
) {
  const column = (
    id: string,
    header: Message,
    width: number,
    cell: Cell,
  ): GridColumnWithoutDateRange<number> => ({
    id,
    header: t(header),
    width,
    minWidth: 140,
    maxWidth: 420,
    cell,
  })
  const text = (value: string): CellContent => ({ kind: 'text', text: value })
  const link = (row: number): CellContent => ({
    kind: 'link',
    text: record(row),
    onOpen: () => {
      onOpen(row)
    },
  })
  const options = (...values: Option[]): CellContent => ({
    kind: 'options',
    options: values.map(({ label, hue }) => ({ label: t(label), hue })),
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  })
  const person =
    (salt: number): Cell =>
    (row) => {
      const names = [
        'gridPersonA',
        'gridPersonB',
        'gridPersonC',
        'gridPersonD',
        'gridPersonE',
        'gridAgent',
      ] as const
      const memberId = pick(names, sample(row, salt, names.length))
      return {
        kind: 'person',
        memberId,
        name: t(memberId),
        agent: memberId === 'gridAgent',
      }
    }
  const status = (row: number) =>
    example === 'grouped' || example === 'ranges' || example === 'bulk'
      ? pick(statuses, row < 4 ? 0 : row < 12 ? 1 : 2)
      : rowStatus(row)
  const start = (row: number) => 5 + sample(row, 1, 13)
  const end = (row: number) => start(row) + 2 + sample(row, 2, 9)
  const date = (day: number): CellContent => ({
    kind: 'date',
    text: t('gridDate', { day }),
  })
  const work = (row: number) => 2 + sample(row, 4, 28)
  const teams = [
    { label: 'gridPlatform', hue: 'teal' },
    { label: 'gridUX', hue: 'purple' },
    { label: 'gridWeb', hue: 'blue' },
    { label: 'gridMobile', hue: 'orange' },
  ] as const satisfies readonly Option[]

  return [
    {
      id: 'title',
      header: t('gridTitle'),
      width: 300,
      minWidth: 180,
      maxWidth: 560,
      rowHeader: true,
      pinned: 'start',
      sort: example === 'grouped' ? 'descending' : 'ascending',
      cell: (row) => {
        countRender('title', row)
        return (example === 'tree' && row === 0) || example === 'ranges'
          ? {
              kind: 'link',
              text: title(row),
              onOpen: () => {
                onOpen(row)
              },
            }
          : text(title(row))
      },
    },
    column('status', 'gridStatus', 140, (row) => options(status(row))),
    column('owner', 'gridOwner', 172, person(5)),
    column('schedule', 'gridSchedule', 192, (row) => ({
      kind: 'date',
      text: t('gridDates', { start: start(row), end: end(row) }),
    })),
    column('risk', 'gridRisk', 152, (row) => {
      if (status(row).label === 'gridDone') return { kind: 'empty' }
      switch (row % 4) {
        case 1:
          return { kind: 'risk', tone: 'warning', text: t('gridToday') }
        case 2:
          return {
            kind: 'risk',
            tone: 'destructive',
            text: t('gridLate', { count: 1 + sample(row, 6, 5) }),
          }
        default:
          return { kind: 'empty' }
      }
    }),
    column('stage', 'gridStage', 248, (row) => ({
      kind: 'node',
      name: t(
        pick(
          [
            'gridDesign',
            'gridDevelopment',
            'gridTesting',
            'gridDeployment',
          ] as const,
          sample(row, 7, 4),
        ),
      ),
      hue: status(row).hue,
      state: t(status(row).label),
    })),
    column('priority', 'gridPriority', 140, (row) =>
      options(
        pick<Option>(
          [
            { label: 'gridHigh', hue: 'red' },
            { label: 'gridMedium', hue: 'orange' },
            { label: 'gridLow', hue: 'gray' },
          ],
          sample(row, 8, 3),
        ),
      ),
    ),
    column('id', 'gridId', 148, link),
    column('team', 'gridTeam', 160, (row) =>
      options(pick(teams, sample(row, 9, teams.length))),
    ),
    column('created', 'gridCreated', 148, (row) => date(start(row) - 3)),
    column('updated', 'gridUpdated', 148, (row) => date(start(row) + 1)),
    column('reviewer', 'gridReviewer', 172, person(10)),
    column('reporter', 'gridReporter', 172, person(11)),
    column('start', 'gridStart', 148, (row) => date(start(row))),
    column('end', 'gridEnd', 148, (row) => date(end(row))),
    column('milestone', 'gridMilestone', 156, (row) =>
      text(t(row < 10 ? 'gridBeta' : 'gridLaunch')),
    ),
    column('depends', 'gridDepends', 148, (row) =>
      row === 0 ? { kind: 'empty' } : link(row - 1),
    ),
    column('release', 'gridRelease', 176, (row) =>
      text(t(row < 15 ? 'gridWinter' : 'gridSpring')),
    ),
    column('tags', 'gridTags', 200, (row) =>
      options(...teams.slice(0, 1 + (row % teams.length))),
    ),
    column('type', 'gridType', 140, (row) =>
      options(
        pick<Option>(
          [
            { label: 'gridFeature', hue: 'green' },
            { label: 'gridBug', hue: 'red' },
            { label: 'gridTask', hue: 'blue' },
          ],
          sample(row, 12, 3),
        ),
      ),
    ),
    column('iteration', 'gridIteration', 148, (row) =>
      text(t('gridSprint', { number: 1 + Math.floor(row / 8) })),
    ),
    {
      ...column('estimate', 'gridEstimate', 148, (row) =>
        text(t('gridHours', { count: work(row) })),
      ),
      align: 'end',
    },
    {
      ...column('remaining', 'gridRemaining', 148, (row) =>
        text(t('gridHours', { count: sample(row, 13, work(row)) })),
      ),
      align: 'end',
    },
    column('project', 'gridProject', 168, () => text(t('gridWorkspace'))),
    column('watcher', 'gridWatcher', 172, person(14)),
    column('stream', 'gridWorkstream', 172, (row) =>
      text(t(row % 2 === 0 ? 'gridWeb' : 'gridMobile')),
    ),
    {
      ...column('completion', 'gridCompletion', 148, (row) =>
        text(
          t('metricPercent', {
            value: Math.round(
              100 * (1 - sample(row, 13, work(row)) / work(row)),
            ),
          }),
        ),
      ),
      align: 'end',
    },
    column('qa', 'gridQA', 172, person(15)),
    column('approver', 'gridApprover', 172, person(16)),
    column('creator', 'gridCreator', 172, person(17)),
  ] satisfies GridColumnWithoutDateRange<number>[]
}

function useMockEdits(
  t: Translate,
  record: (row: number) => string,
  serverChange: ServerChange,
) {
  const [cells, setCells] = useState(new Map<string, GridCellCommit>())
  const [statuses, setStatuses] = useState(new Map<string, GridCellStatus>())
  const [history] = useState(() => createHistory<GridCommit['cells']>())
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)
  function text(row: number, column: string) {
    const saved = cells.get(String(row) + ':' + column)
    return saved?.kind === 'text' ? saved.value : undefined
  }
  const [revision, setRevision] = useState(0)
  const [removed, setRemoved] = useState(false)
  const [locked, setLocked] = useState(false)
  const [previousChange, setPreviousChange] = useState<ServerChange>('none')
  const firstRemoved = removed || serverChange === 'remove'
  function updateMilestone() {
    setStatuses((current) => {
      const next = new Map(current)
      next.delete('0:milestone')
      return next
    })
    setCells((current) => {
      const currentCell = current.get('0:milestone')
      const previous =
        currentCell?.kind === 'text' ? currentCell.value : t('gridBeta')
      const value =
        previous === t('gridLaunch') ? t('gridBeta') : t('gridLaunch')
      return new Map(current).set('0:milestone', {
        kind: 'text',
        columnId: 'milestone',
        rowId: '0',
        value,
        previous,
      })
    })
  }
  if (previousChange !== serverChange) {
    setPreviousChange(serverChange)
    if (serverChange === 'update') updateMilestone()
  }
  const [hold, setHold] = useState<{
    pending: Promise<void>
    release: () => void
  }>()
  const [message, setMessage] = useState(t('gridFailure'))
  const [fail, setFail] = useState(false)
  function toggleDelay() {
    if (hold) {
      hold.release()
      setHold(undefined)
      return
    }
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    setHold({ pending, release })
  }
  function save(changes: readonly GridCellCommit[], status: GridCellStatus) {
    setCells((current) => {
      const next = new Map(current)
      for (const cell of changes)
        next.set(cell.rowId + ':' + cell.columnId, cell)
      return next
    })
    setStatuses((current) => {
      if (status === undefined && current.size === 0) return current
      const next = new Map(current)
      for (const { rowId, columnId } of changes) {
        const key = rowId + ':' + columnId
        if (status !== undefined) next.set(key, status)
        else next.delete(key)
      }
      return next
    })
  }
  async function onCommit({ cells: changes }: GridCommit) {
    setNotice('')
    setConflict(false)
    if (hold || fail) {
      save(changes, 'pending')
      setFail(false)
      await hold?.pending
      if (fail) {
        save(invertCells(changes), { error: message })
        return
      }
    }
    save(changes, undefined)
    history.record(changes)
  }
  function replay(direction: 'undo' | 'redo') {
    const changes = direction === 'undo' ? history.undo() : history.redo()
    if (!changes) return
    const batch = direction === 'undo' ? invertCells(changes) : changes
    if (
      batch.some(({ rowId, columnId, previous }) => {
        const key = rowId + ':' + columnId
        return (
          statuses.get(key) === 'pending' ||
          cells.get(key)?.value !== previous ||
          (rowId === '0' && (firstRemoved || locked || serverChange === 'lock'))
        )
      })
    ) {
      if (direction === 'undo') history.redo()
      else history.undo()
      setConflict(true)
      return
    }
    setConflict(false)
    save(batch, undefined)
    setNotice('')
  }
  return {
    cells,
    text,
    notice,
    firstRemoved,
    props: {
      pasteLabels: usePasteLabels(),
      onCommit,
      onSkip: ({ cells: missed, outside, unreadable }: GridSkipped) => {
        setNotice(
          unreadable
            ? t('gridUnreadable')
            : t('gridSkipped', { count: missed.length + outside }),
        )
      },
      onUndo: () => {
        replay('undo')
      },
      onRedo: () => {
        replay('redo')
      },
      resultKey:
        'editable-' + String(revision) + String(serverChange === 'replace'),
      layoutRevision: Number(firstRemoved),
      canEdit: (row: number) =>
        row !== 1 && !(row === 0 && (locked || serverChange === 'lock')),
      conflictHintText: t('gridConflictHint'),
      pendingLabel: t('gridSaving'),
      cellStatus: (rowId: string, columnId: string) =>
        statuses.get(rowId + ':' + columnId),
      formatCommitError: ({
        row,
        header,
        error,
      }: GridCommitErrorContext<number>) =>
        t('gridCommitError', { record: record(row), header, error }),
      editDiscardedText: (header: string) => t('gridDiscarded', { header }),
    },
    controls: (
      <>
        {conflict && <output>{t('gridHistoryConflict')}</output>}
        <Input
          label={t('gridFailureMessage')}
          value={message}
          onChange={setMessage}
        />
        <Inline className="gap-2">
          <Button onClick={toggleDelay}>
            {t(hold ? 'gridReleaseSaves' : 'gridHoldSaves')}
          </Button>
          <Button
            onClick={() => {
              setFail(!fail)
            }}
          >
            {t(fail ? 'gridUndoFailure' : 'gridFailNext')}
          </Button>
          <Button onClick={updateMilestone} disabled={firstRemoved}>
            {t('gridUpdateMilestone')}
          </Button>
          <Button
            onClick={() => {
              setRevision(revision + 1)
            }}
          >
            {t('gridReplaceResults')}
          </Button>
          <Button
            onClick={() => {
              setLocked(!locked)
            }}
            disabled={firstRemoved || serverChange === 'lock'}
          >
            {t(locked ? 'gridUnlockFirst' : 'gridLockFirst')}
          </Button>
          <Button
            onClick={() => {
              setRemoved(!removed)
            }}
            disabled={serverChange === 'remove'}
          >
            {t(removed ? 'gridRestoreFirst' : 'gridRemoveFirst')}
          </Button>
        </Inline>
      </>
    ),
  }
}

type RowControls = Pick<
  GridCommonProps<number>,
  'selection' | 'onSelectionChange' | 'rowIds' | 'bulkBar'
>

function Selection({
  bulk,
  resultKey,
  itemCount,
  rowIds,
  children,
}: {
  resultKey: string
  itemCount: number
  rowIds: RowControls['rowIds']
  children: (controls: RowControls) => ReactNode
  bulk?: { filtered: boolean; toggle: () => void } | undefined
}) {
  const t = useMessages()
  const rows = useRowSelection(resultKey + ':' + String(itemCount))
  const [notice, report] = useState('')
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState<(() => void)[]>([])
  const delayed = useCallback<typeof rowIds>(
    (start, end, signal) =>
      new Promise<readonly string[]>((resolve) => {
        // Hold even canceled replies so a late answer can be tested.
        setWaiting((previous) => [
          ...previous,
          () => {
            resolve(rowIds(start, end, signal))
          },
        ])
      }),
    [rowIds],
  )
  if (!bulk) return children({ ...rows, rowIds })
  return (
    <>
      {children({
        ...rows,
        rowIds: delayed,
        bulkBar: bulkActions(t, rows.selection, itemCount, report, {
          filtered: bulk.filtered,
          busy,
          start: () => {
            setBusy(true)
          },
          clear: () => {
            rows.onSelectionChange({ mode: 'some', ids: new Set() })
          },
        }),
      })}
      <Inline className="gap-2">
        <Button onClick={bulk.toggle}>
          {t(bulk.filtered ? 'bulkShow' : 'bulkFilter')}
        </Button>
        <Button
          disabled={waiting.length === 0}
          onClick={() => {
            for (const release of waiting) release()
            setWaiting([])
          }}
        >
          {t('bulkRelease')}
        </Button>
        <Button
          disabled={!busy}
          onClick={() => {
            setBusy(false)
          }}
        >
          {t('bulkFinish')}
        </Button>
      </Inline>
      {notice && <output>{notice}</output>}
    </>
  )
}

type FixtureProps = Pick<
  Args,
  'example' | 'onOpenRow' | 'onRangeChange' | 'onColumnResize'
> & {
  columnOrder?: 'initial' | 'reversed' | 'removed'
  serverChange: ServerChange
  locale: Args['locale']
}

function Fixture({
  columnOrder = 'initial',
  example,
  locale,
  serverChange,
  onOpenRow,
  onRangeChange,
  onColumnResize,
}: FixtureProps) {
  const t = useMessages()
  const formatCount = useCountFormat()
  const [loaded, setLoaded] = useState(false)
  const detail = example.startsWith('detail')
  const [limit, setLimit] = useState(10000)
  const [widths, setWidths] = useState(new Map<string, number>())
  const [filtered, setFiltered] = useState(false)
  const windowed = example === 'ranges' || example === 'bulk'
  const [collapsed, setCollapsed] = useState(
    new Set(windowed ? [] : ['gridReview']),
  )
  const [loadedRows, setLoadedRows] = useState(new Set<number>())
  const following = detail || example === 'opened'
  const [request, setRequest] = useState<object>()
  const [visible, setVisible] = useState(detail)
  const [opened, setOpened] = useState<number | undefined>(
    detail ? 2 : following ? 0 : undefined,
  )
  const [reverse, setReverse] = useState(false)
  const focus = useListFocus()
  const position = (index: number) => (reverse ? limit - 1 - index : index)
  const toggle = (id: string) => {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }
  const record = (row: number) => t('gridRecord', { id: String(1001 + row) })
  const edits = useMockEdits(t, record, serverChange)
  const clipboard = example === 'clipboard'
  const pickers = usePickers(locale, edits.cells, clipboard)
  const dateColumns = useDateColumns(locale, edits.cells)
  const title = (row: number, unique = true) => {
    const saved = edits.text(row, 'title')
    if (saved !== undefined) return saved
    const name = t(pick(titles, row))
    return !unique || row < titles.length
      ? name
      : t('gridUnique', { title: name, record: record(row) })
  }
  const related = opened === limit - 1 ? 2 : limit - 1
  const open = (row: number) => {
    if (detail) {
      setRequest({})
      setVisible(true)
    }
    setOpened(row)
    onOpenRow(row)
  }
  const milestone = (row: number) =>
    edits.text(row, 'milestone') ?? t(row < 10 ? 'gridBeta' : 'gridLaunch')
  const editableColumns: GridColumnWithoutDateRange<number>[] = [
    {
      id: 'title',
      header: t('gridTitle'),
      width: 300,
      minWidth: 180,
      maxWidth: 560,
      rowHeader: true,
      pinned: 'start',
      ...(following
        ? {
            sort: reverse ? ('descending' as const) : ('ascending' as const),
            onSort: () => {
              setReverse(!reverse)
            },
          }
        : {}),
      cell: (row) => {
        countRender('title', row)
        return {
          kind: 'link',
          text: title(row),
          onOpen: () => {
            open(row)
          },
        }
      },
      edit: { kind: 'text', value: title },
    },
    {
      id: 'milestone',
      header: t('gridMilestone'),
      width: 240,
      minWidth: 140,
      maxWidth: 420,
      cell: (row) => ({ kind: 'text', text: milestone(row) }),
      edit: {
        kind: 'text',
        value: milestone,
        maxLength: 12,
        validate: (value) =>
          value.trim() === '' ? t('gridMilestoneRequired') : undefined,
      },
    },
    {
      id: 'id',
      header: t('gridId'),
      width: 148,
      minWidth: 140,
      maxWidth: 420,
      cell: (row) => ({ kind: 'text', text: record(row) }),
    },
  ]
  const reading = fixtureColumns(t, example, title, record, open)
  if (columnOrder === 'reversed')
    reading.splice(1, 2, ...reading.slice(1, 3).reverse())
  if (columnOrder === 'removed') reading.splice(1, 1)
  const columns = (
    following
      ? [...editableColumns, ...reading.slice(1, 7)]
      : example === 'editable'
        ? editableColumns
        : example === 'pickers'
          ? [
              ...reading.slice(0, 1),
              ...pickers.columns,
              ...reading.slice(7, 16),
            ]
          : reading
  ).map((column) => ({
    ...column,
    width: widths.get(column.id) ?? column.width,
  }))
  const planned = example === 'bulk' ? 1228 : example === 'ranges' ? 512 : 6
  const byStatus = example === 'grouped' || windowed
  const rows = byStatus
    ? grouped(t, collapsed, planned, filtered)
    : example === 'tree'
      ? hierarchy(collapsed)
      : undefined
  const label = byStatus
    ? t('gridByStatus')
    : example === 'tree'
      ? t('gridHierarchy')
      : t('gridItemsTitle')
  const rowCount =
    rows?.length ??
    (example === 'empty' ? 0 : limit - Number(edits.firstRemoved))
  const resultKey = following
    ? example + String(reverse)
    : example === 'editable'
      ? edits.props.resultKey
      : example === 'loading'
        ? example + String(limit)
        : filtered
          ? 'bulk-filtered'
          : example
  const listIds: RowControls['rowIds'] = (start, end) =>
    Promise.resolve(
      rows
        ? rows
            .slice(start, end)
            .flatMap((row) => (row.kind === 'item' ? [row.id] : []))
        : Array.from({ length: end - start }, (_, i) =>
            String(position(start + i) + Number(edits.firstRemoved)),
          ),
    )
  const itemCount =
    example === 'tree'
      ? 48
      : byStatus
        ? groupSize(12 + planned, filtered)
        : rowCount
  const shared = {
    label,
    columns,
    rowCount,
    resultKey,
    layoutRevision: [...collapsed].join(','),
    itemCount,
    getRow: storyRows('grid', (index) => {
      if ((windowed || following) && !loadedRows.has(index)) return undefined
      if (following) return item(position(index))
      if (rows !== undefined) return rows.at(index)
      if (example === 'loading' && !loaded && index >= 50) return undefined
      return item(index + Number(edits.firstRemoved))
    }),
    tree: example === 'tree',
    onRangeChange: (start, end) => {
      onRangeChange(start, end)
      if (windowed || following) {
        setLoadedRows((current) => {
          const next = new Set(current)
          for (let index = start; index < end; index++) next.add(index)
          return next.size === current.size ? current : next
        })
      }
    },
    selectRowLabel: (row) => t('gridSelectRow', { title: title(row) }),
    onGroupToggle: toggle,
    onExpandToggle: toggle,
    onColumnResize: (id, width) => {
      setWidths(new Map(widths).set(id, width))
      onColumnResize(id, width)
    },
    resizeLabel: (header) => t('gridResize', { header }),
    emptyText: t(example === 'empty' ? 'gridEmpty' : 'gridBlank'),
    rowNumbers: example !== 'empty',
    formatRowNumber: (value) => t('metricNumber', { value }),
    formatCount,
    selectAllLabel: t('gridSelectAll'),
    rangeLabels: useRangeLabels(),
    resizeMenu: (header) => t('gridColumnMenu', { header }),
    narrowLabel: t('gridNarrow'),
    widenLabel: t('gridWiden'),
  } satisfies Omit<
    GridProps<number>,
    'selection' | 'onSelectionChange' | 'rowIds'
  >
  const editing = {
    layoutRevision: edits.props.layoutRevision,
    onCommit: edits.props.onCommit,
    onSkip: edits.props.onSkip,
    onUndo: edits.props.onUndo,
    onRedo: edits.props.onRedo,
    pasteLabels: edits.props.pasteLabels,
    pendingLabel: edits.props.pendingLabel,
    formatCommitError: edits.props.formatCommitError,
    editDiscardedText: edits.props.editDiscardedText,
    conflictHintText: edits.props.conflictHintText,
  }
  return (
    <>
      <Selection
        resultKey={resultKey}
        itemCount={itemCount}
        rowIds={listIds}
        bulk={
          example === 'bulk'
            ? {
                filtered,
                toggle: () => {
                  setFiltered(!filtered)
                  setLoadedRows(new Set())
                },
              }
            : undefined
        }
      >
        {({ selection, onSelectionChange, rowIds, bulkBar }) => {
          const selected = { selection, onSelectionChange, rowIds, bulkBar }
          return clipboard || example === 'dates' ? (
            <Grid
              {...shared}
              {...selected}
              {...editing}
              columns={(clipboard
                ? [
                    ...editableColumns.slice(0, 2),
                    ...pickers.columns,
                    ...dateColumns.columns,
                  ]
                : [
                    ...columns.slice(0, 1),
                    ...dateColumns.columns,
                    ...columns.slice(4, 13),
                  ]
              ).map((column) => ({
                ...column,
                width: widths.get(column.id) ?? column.width,
              }))}
              dates={dateColumns.dates}
              editLabels={clipboard ? pickers.editLabels : undefined}
              canEdit={(row) => !clipboard || row !== 1}
              cellStatus={(rowId, columnId) =>
                clipboard && rowId === '2' && columnId === 'milestone'
                  ? 'pending'
                  : undefined
              }
            />
          ) : example === 'pickers' ? (
            <Grid
              {...shared}
              {...selected}
              {...editing}
              cellStatus={edits.props.cellStatus}
              editLabels={pickers.editLabels}
              canEdit={() => true}
            />
          ) : example === 'editable' || following ? (
            <Grid
              fill={detail}
              opened={
                following && (!detail || visible) && opened !== undefined
                  ? { id: String(opened), index: position(opened) }
                  : undefined
              }
              focusRef={following ? focus.attach : undefined}
              {...shared}
              {...selected}
              {...editing}
              canEdit={edits.props.canEdit}
              cellStatus={edits.props.cellStatus}
            />
          ) : (
            <Grid {...shared} {...selected} />
          )
        }}
      </Selection>
      {clipboard && (
        <Inline className="gap-2">
          <Button onClick={edits.props.onUndo}>{t('gridUndo')}</Button>
          <Button onClick={edits.props.onRedo}>{t('gridRedo')}</Button>
          {edits.notice && <output>{edits.notice}</output>}
        </Inline>
      )}
      {example === 'dates' && dateColumns.controls}
      {(example === 'pickers' || clipboard) && pickers.controls}
      {example === 'editable' && edits.controls}
      {example === 'loading' && (
        <>
          <Button
            onClick={() => {
              setLoaded(true)
            }}
          >
            {t('gridLoad')}
          </Button>
          <Button
            onClick={() => {
              setLimit(10)
            }}
          >
            {t('gridTen')}
          </Button>
          <Button
            onClick={() => {
              setLimit(0)
            }}
          >
            {t('gridClear')}
          </Button>
        </>
      )}
      {detail && opened !== undefined ? (
        <ItemDrawer
          open={visible}
          onOpenChange={setVisible}
          focusRequest={request}
          returnFocus={focus.ref}
          status={{
            label: t(rowStatus(opened).label),
            hue: rowStatus(opened).hue,
          }}
          record={record(opened)}
          title={title(opened, false)}
          milestone={milestone(opened)}
          related={{
            title: [record(related), title(related, false)].join(' '),
            open: () => {
              setOpened(related)
            },
          }}
          pending={
            !loaded &&
            (example === 'detail-loading' || example === 'detail-failed')
              ? {
                  mode: example === 'detail-loading' ? 'loading' : 'failed',
                  complete: () => {
                    setLoaded(true)
                    setRequest({})
                  },
                }
              : undefined
          }
        />
      ) : (
        opened !== undefined &&
        (following ? (
          <OpenedPanel
            title={title(opened)}
            previous={
              position(opened) > 0
                ? () => {
                    open(opened - (reverse ? -1 : 1))
                  }
                : undefined
            }
            next={
              position(opened) < rowCount - 1
                ? () => {
                    open(opened + (reverse ? -1 : 1))
                  }
                : undefined
            }
            close={() => {
              setOpened(undefined)
              focus.focus()
            }}
          />
        ) : (
          <output>{t('gridOpened', { title: title(opened) })}</output>
        ))
      )}
    </>
  )
}

function DensitySwitch({
  density,
  onChange,
}: {
  density: Args['density']
  onChange: (density: Args['density']) => void
}) {
  const t = useMessages()
  const next = density === 'comfortable' ? 'compact' : 'comfortable'
  return (
    <Button
      onClick={() => {
        onChange(next)
      }}
    >
      {t(next)}
    </Button>
  )
}

function GridExample({
  theme,
  density,
  locale,
  example,
  serverChange = 'none',
  onOpenRow,
  onRangeChange,
  onColumnResize,
}: Args) {
  const [override, setOverride] = useState<Args['density']>()
  const current = override ?? density
  const fixture = (
    <Fixture
      locale={locale}
      key={example + locale}
      example={example}
      serverChange={example === 'editable' ? serverChange : 'none'}
      onOpenRow={onOpenRow}
      onRangeChange={onRangeChange}
      onColumnResize={onColumnResize}
    />
  )
  return (
    <StoryLocale locale={locale}>
      <div className="min-w-0">
        <Scope theme={theme} density={current}>
          {example.startsWith('detail') ? (
            <ViewFrame edgeToEdge>{fixture}</ViewFrame>
          ) : (
            fixture
          )}
          {example === 'work-items' && (
            <DensitySwitch density={current} onChange={setOverride} />
          )}
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/Grid',
  component: GridExample,
  args: {
    theme: 'light',
    density: 'comfortable',
    locale: 'en',
    onRangeChange: fn(),
    onOpenRow: fn(),
    onColumnResize: fn(),
  },
} satisfies Meta<typeof GridExample>
export default meta
type Story = StoryObj<typeof meta>

export const Opened: Story = { args: { example: 'opened' } }
export const ReorderedColumns: Story = {
  args: { example: 'work-items' },
  play: async ({ args, mount, userEvent }) => {
    const change =
      fn<(order: NonNullable<FixtureProps['columnOrder']>) => void>()
    function Columns() {
      const [order, setOrder] =
        useState<NonNullable<FixtureProps['columnOrder']>>('initial')
      useLayoutEffect(() => {
        change.mockImplementation(setOrder)
      }, [])
      return (
        <Fixture
          example="work-items"
          locale={args.locale}
          serverChange="none"
          columnOrder={order}
          onRangeChange={args.onRangeChange}
          onOpenRow={args.onOpenRow}
          onColumnResize={args.onColumnResize}
        />
      )
    }
    const canvas = await mount(
      <StoryLocale locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Columns />
        </Scope>
      </StoryLocale>,
    )
    const trigger = { name: /Column options for Status|“状态”列选项/ }
    const widen = { name: /Widen column|增大列宽/ }
    await userEvent.click(await canvas.findByRole('button', trigger))
    await canvas.findByRole('menuitem', widen)
    change('reversed')
    await waitFor(async () => {
      const headers = canvas.getAllByRole('columnheader')
      await expect(headers[2]).toHaveAccessibleName(/Assignee|负责人/)
    })
    await userEvent.click(await canvas.findByRole('menuitem', widen))
    await expect(args.onColumnResize).toHaveBeenLastCalledWith('status', 148)
    await waitFor(async () => {
      await expect(canvas.getByRole('grid')).toHaveFocus()
    })
    await userEvent.click(canvas.getByRole('button', trigger))
    await canvas.findByRole('menuitem', widen)
    change('removed')
    await waitFor(async () => {
      await expect(canvas.queryByRole('menu')).toBeNull()
    })
    change('initial')
    await canvas.findByRole('button', trigger)
    await expect(canvas.queryByRole('menu')).toBeNull()
  },
}
export const WorkItems: Story = {
  args: { example: 'work-items' },
  play: async ({ canvas, userEvent, args, step }) => {
    const grid = canvas.getByRole('grid')
    await fireEvent.scroll(grid, { target: { scrollTop: 399 } })
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(3, 28)
    })
    const before = args.onRangeChange.mock.calls.length
    await fireEvent.scroll(grid, { target: { scrollTop: 400 } })
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(4, 28)
    })
    await expect(args.onRangeChange).toHaveBeenCalledTimes(before + 1)
    await fireEvent.scroll(grid, { target: { scrollTop: 401 } })
    await expect(args.onRangeChange).toHaveBeenCalledTimes(before + 1)
    const middle = canvas.getAllByRole('row').slice(1)
    await expect(middle).toHaveLength(25)
    for (const [i, r] of middle.entries())
      await expect(r).toHaveAttribute(
        'aria-rowindex',
        String(i === 0 ? 2 : i + 5),
      )
    await fireEvent.scroll(grid, { target: { scrollTop: 0 } })
    await userEvent.tab()
    await expect(grid).toHaveFocus()
    await userEvent.tab()
    await expect(canvas.getByRole('button', { name: 'Compact' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect(grid).toHaveFocus()
    await expect(grid).toHaveAttribute('aria-rowcount', '10001')
    await expect(grid).toHaveAttribute('aria-colcount', '31')
    await userEvent.click(
      canvas.getByRole('button', { name: 'Column options for Title' }),
    )
    const widen = await canvas.findByRole('menuitem', { name: 'Widen column' })
    await waitFor(async () => {
      await expect(widen).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(grid).toHaveFocus()
    })
    await userEvent.keyboard('{Control>}{Home}{/Control}')
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/--1-0$/),
    )
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-0-1$/),
    )
    const row = canvas.getAllByRole('row').at(1)
    await expect(row).toHaveAttribute('aria-rowindex', '2')
    const title = canvas.getByRole('columnheader', { name: 'Title' })
    await expect(title).toHaveAttribute('aria-sort', 'ascending')
    // Testing Library maps native td to cell. The browser spec also checks
    // the context-dependent gridcell role with Playwright.
    await expect(canvas.getAllByRole('cell').at(0)).toHaveAttribute(
      'aria-colindex',
      '1',
    )
    await userEvent.keyboard(' ')
    await expect(row).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard(' ')
    await expect(row).toHaveAttribute('aria-selected', 'false')
    const checkbox = canvas.getByRole('checkbox', {
      name: 'Select Prepare the release plan',
    })
    await userEvent.click(checkbox)
    await expect(checkbox).toBeChecked()
    await userEvent.keyboard('{Shift>}{Space}{/Shift}')
    await expect(checkbox).toBeChecked()
    await expect(row).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Shift>}{Space}{/Shift}')
    await expect(checkbox).toBeChecked()
    await expect(row).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard(' ')
    await expect(checkbox).not.toBeChecked()
    const handle = canvas.getAllByRole('separator').at(0)
    await userEvent.keyboard('{F2}')
    await expect(grid).toHaveFocus()
    await userEvent.keyboard('{Control>}{Home}{/Control}{F2}')
    await expect(handle).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(handle).toHaveAttribute('aria-valuenow', '308')
    await expect(args.onColumnResize).toHaveBeenCalledTimes(1)
    await expect(args.onColumnResize).toHaveBeenCalledWith('title', 308)
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}{Escape}')
    await expect(handle).toHaveAttribute('aria-valuenow', '276')
    await expect(grid).toHaveFocus()
    if (!handle) throw Error('GRID_RESIZE_HANDLE')
    const secondaryDownAllowed = fireEvent.pointerDown(handle, {
      pointerId: 1,
      button: 1,
      clientX: 200,
      cancelable: true,
    })
    await expect(secondaryDownAllowed).toBe(true)
    await expect(grid).toHaveFocus()
    const primaryDownAllowed = fireEvent.pointerDown(handle, {
      pointerId: 1,
      button: 0,
      clientX: 200,
      cancelable: true,
    })
    await expect(primaryDownAllowed).toBe(false)
    await expect(handle).toHaveFocus()
    await fireEvent.pointerMove(handle, { pointerId: 1, clientX: 224 })
    await expect(handle).toHaveAttribute('aria-valuenow', '300')
    await expect(args.onColumnResize).toHaveBeenCalledTimes(2)
    await fireEvent.pointerUp(handle, { pointerId: 1, clientX: 224 })
    await expect(grid).toHaveFocus()
    await expect(args.onColumnResize).toHaveBeenCalledTimes(3)
    await expect(args.onColumnResize).toHaveBeenLastCalledWith('title', 300)
    await userEvent.keyboard('{Control>}{End}{/Control}')
    await waitFor(async () => {
      await expect(grid).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-9999-30$/),
      )
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(9982, 10000)
    })
    const last = canvas.getAllByRole('row').at(-1)
    if (!last) throw Error('GRID_LAST_ROW')
    await expect(last).toHaveAttribute('aria-rowindex', '10001')
    const lastCell = within(last).getAllByRole('cell').at(-1)
    await expect(lastCell).toHaveAttribute('aria-colindex', '31')
    const mounted = canvas.getAllByRole('row').length - 1
    const header = canvas.getAllByRole('row').at(0)
    if (!header) throw Error('GRID_HEADER')
    const unpinned = within(header).getAllByRole('columnheader').length - 2
    const visible = Math.ceil((480 - 36) / 40)
    await step(
      'Mounted rows ' +
        String(mounted) +
        ', unpinned columns ' +
        String(unpinned),
      async () => {
        await expect(mounted).toBeLessThanOrEqual(visible + 2 * 6 + 1)
        await expect(unpinned).toBeLessThanOrEqual(16)
      },
    )
    const calls = args.onRangeChange.mock.calls.length
    await fireEvent.scroll(grid, { target: { scrollTop: 400000 } })
    await expect(args.onRangeChange).toHaveBeenCalledTimes(calls)
    await fireEvent.scroll(grid, { target: { scrollTop: 0 } })
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, 18)
      await expect(canvas.getAllByRole('row').at(1)).toHaveAttribute(
        'aria-rowindex',
        '2',
      )
      await expect(lastCell).toBeInTheDocument()
    })
    await fireEvent.scroll(grid, { target: { scrollTop: 400000 } })
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(9982, 10000)
      await expect(lastCell).toBeInTheDocument()
    })
    await userEvent.keyboard('{Control>}{Home}{/Control}')
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(
        0,
        expect.any(Number),
      )
    })
    const comfortable = canvas.getAllByRole('row').length
    await userEvent.keyboard('{ArrowRight}{Enter}')
    for (const [name, size] of [
      ['Widen column', '308'],
      ['Narrow column', '300'],
    ] as const) {
      await userEvent.click(await canvas.findByRole('menuitem', { name }))
      await waitFor(async () => {
        await expect(grid).toHaveFocus()
      })
      await expect(grid).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/--1-1$/),
      )
      await expect(handle).toHaveAttribute('aria-valuenow', size)
      await userEvent.keyboard('{Enter}')
    }
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(grid).toHaveFocus()
    })
    await userEvent.click(canvas.getByRole('button', { name: 'Compact' }))
    await waitFor(async () => {
      await expect(canvas.getAllByRole('row').length).toBeGreaterThan(
        comfortable,
      )
      await expect(canvas.getAllByRole('row').at(1)).toHaveStyle({
        height: '32px',
      })
    })
  },
}
export const Grouped: Story = {
  args: { example: 'grouped' },
  play: async ({ canvas, userEvent }) => {
    const grid = canvas.getByRole('grid')
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    await expect(grid).toHaveAttribute('aria-rowcount', '10')
    await expect(
      canvas.getByRole('button', { name: 'In progress' }),
    ).toHaveAttribute('aria-expanded', 'false')
    await userEvent.keyboard('{Enter}')
    await expect(grid).toHaveAttribute('aria-rowcount', '14')
  },
}
export const Clipboard: Story = { args: { example: 'clipboard' } }
export const Bulk: Story = { args: { example: 'bulk' } }
export const Ranges: Story = {
  args: { example: 'ranges' },
}
export const Tree: Story = {
  args: { example: 'tree' },
  play: async ({ canvas, userEvent, args }) => {
    const tree = canvas.getByRole('treegrid')
    await userEvent.tab()
    const link = canvas.getByRole('button', {
      name: 'Prepare the release plan',
    })
    await fireEvent.click(link)
    await expect(args.onOpenRow).toHaveBeenCalledTimes(1)
    await userEvent.click(link)
    await expect(args.onOpenRow).toHaveBeenCalledTimes(2)
    await userEvent.keyboard('{Enter}')
    await expect(args.onOpenRow).toHaveBeenCalledTimes(3)
    const toggle = canvas.getAllByRole('button', { expanded: true }).at(0)
    if (!toggle) throw Error('GRID_TOGGLE')
    await userEvent.click(toggle)
    await expect(args.onOpenRow).toHaveBeenCalledTimes(3)
    await expect(tree).toHaveAttribute('aria-rowcount', '45')
    await expect(canvas.getAllByRole('row').at(1)).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await userEvent.keyboard('{ArrowRight}')
    await expect(tree).toHaveAttribute('aria-rowcount', '49')
    await userEvent.keyboard('{ArrowLeft}')
    await expect(tree).toHaveAttribute('aria-rowcount', '45')
    await userEvent.keyboard('{ArrowRight}')
    await expect(canvas.getAllByRole('row').at(5)).toHaveAttribute(
      'aria-posinset',
      '2',
    )
    await expect(canvas.getAllByRole('row').at(5)).toHaveAttribute(
      'aria-setsize',
      '2',
    )
    await expect(canvas.getAllByRole('row').at(3)).toHaveAttribute(
      'aria-level',
      '3',
    )
    await userEvent.keyboard('{Control>}{End}{/Control}')
    await waitFor(async () => {
      const rows = canvas.getAllByRole('row')
      await expect(rows.at(-2)).toHaveAttribute('aria-posinset', '32')
      await expect(rows.at(-2)).toHaveAttribute('aria-setsize', '32')
      await expect(rows).toHaveLength(19)
    })
  },
}
export const Loading: Story = {
  args: { example: 'loading' },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.tab()
    await userEvent.keyboard('{Control>}{End}{/Control}')
    await waitFor(async () => {
      await expect(canvas.getAllByRole('row').at(-1)).toHaveAttribute(
        'aria-busy',
        'true',
      )
    })
    const pending = canvas.getAllByRole('row').at(-1)
    if (!pending) throw Error('GRID_PENDING')
    await expect(
      within(pending).getAllByRole('cell')[1],
    ).not.toBeEmptyDOMElement()
    await userEvent.click(
      canvas.getByRole('button', { name: 'Load remaining rows' }),
    )
    await expect(pending).toHaveAttribute('aria-busy', 'false')
    await expect(within(pending).getByText(/WEB-11000/)).toBeVisible()
    for (const [name, count] of [
      ['First ten', 10],
      ['Clear results', 0],
    ] as const) {
      const before = args.onRangeChange.mock.calls.length
      await userEvent.click(canvas.getByRole('button', { name }))
      await waitFor(async () => {
        await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, count)
      })
      await expect(args.onRangeChange.mock.calls.slice(before)).toEqual([
        [0, count],
      ])
    }
  },
}
export const Dates: Story = {
  args: { example: 'dates' },
  play: async ({ canvas, userEvent }) => {
    const grid = canvas.getByRole('grid', { name: 'Work items' })
    const row = await canvas.findByRole('row', {
      name: /Prepare the release plan/,
    })
    const period = within(row).getByText(/2026-12-11/)
    await userEvent.click(period)
    await userEvent.keyboard('{Enter}')
    const start = await canvas.findByRole('textbox', { name: 'Start' })
    await waitFor(async () => {
      await expect(start).toHaveFocus()
    })
    await userEvent.keyboard('2026-12-25{Enter}')
    await expect(canvas.getByText('End precedes start')).toBeVisible()
    await userEvent.clear(start)
    await userEvent.keyboard('2026-12-14{Enter}')
    await expect(grid).toHaveFocus()
    await expect(within(row).getByText(/2026-12-14/)).toBeVisible()
    await userEvent.keyboard('{ArrowRight}{F2}')
    const review = await canvas.findByRole('dialog', { name: 'Review dates' })
    await expect(
      within(review).queryByRole('button', { name: 'Clear' }),
    ).toBeNull()
    await waitFor(async () => {
      await expect(
        within(review).getByRole('textbox', { name: 'Start' }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{Escape}')
    await expect(grid).toHaveFocus()
  },
}

export const Pickers: Story = {
  args: { example: 'pickers' },
  play: async ({ canvas, userEvent }) => {
    const grid = canvas.getByRole('grid')
    const row = await canvas.findByRole('row', {
      name: /Prepare the release plan/,
    })
    async function picker(name: string) {
      const input = await canvas.findByRole('combobox', { name })
      await waitFor(async () => {
        await expect(input).toHaveFocus()
      })
      return input
    }
    await userEvent.click(within(row).getByText('In progress'))
    await userEvent.keyboard('d')
    const status = await picker('Status')
    await userEvent.keyboard('o')
    await expect(status).toHaveValue('do')
    await userEvent.click(await canvas.findByRole('option', { name: 'Done' }))
    await expect(grid).toHaveFocus()
    await expect(within(row).getByText('Done')).toBeVisible()
    await userEvent.keyboard('{ArrowRight}{F2}')
    const labels = await picker('Labels')
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Clear selection' }),
    )
    await userEvent.keyboard('{Tab}')
    await expect(labels).toHaveFocus()
    await expect(labels).toHaveAccessibleDescription(
      'Choose at least one label',
    )
    await userEvent.keyboard('{Escape}')
    await expect(grid).toHaveFocus()
    await expect(within(row).getByText('Web')).toBeVisible()
    await userEvent.keyboard('{Enter}')
    await picker('Labels')
    await userEvent.click(await canvas.findByRole('option', { name: 'Web' }))
    await userEvent.keyboard('{Tab}')
    await expect(grid).toHaveFocus()
    await expect(within(row).queryByText('Web')).toBeNull()
    await userEvent.keyboard('L')
    await picker('Assignee')
    await userEvent.keyboard('eo')
    await userEvent.click(
      await canvas.findByRole('option', { name: 'Leo Park' }),
    )
    await expect(grid).toHaveFocus()
    await expect(within(row).getByText('Leo Park')).toBeVisible()
  },
}
export const Editable: Story = {
  args: { example: 'editable', serverChange: 'none' },
  argTypes: {
    serverChange: {
      control: 'select',
      options: ['none', 'update', 'replace', 'remove', 'lock'],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const grid = canvas.getByRole('grid')
    const row = await canvas.findByRole('row', { name: /WEB-1001/ })
    const milestone = within(row).getByRole('cell', { name: 'Public beta' })
    const failure = canvas.getByRole('button', { name: 'Fail next save' })
    const delay = canvas.getByRole('button', { name: 'Hold saves' })
    await userEvent.click(delay)
    await userEvent.click(milestone)
    await userEvent.keyboard('{ArrowLeft}{F2}')
    const title = within(grid).getByRole('textbox', { name: 'Title' })
    await expect(title).toHaveFocus()
    await userEvent.keyboard('Discard{ArrowLeft}')
    await fireEvent.scroll(grid, {
      target: { scrollTop: Number.MAX_SAFE_INTEGER },
    })
    await canvas.findByText('WEB-11000')
    await expect(title).toHaveFocus()
    await userEvent.keyboard('X')
    await expect(title).toHaveValue('DiscarXd')
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByText('WEB-11000')).toBeNull()
    })
    await expect(grid).toHaveFocus()
    await expect(
      within(row).getByText('Prepare the release plan'),
    ).toBeVisible()
    await userEvent.keyboard('{ArrowRight}{Enter}')
    const input = within(grid).getByRole('textbox', { name: 'Milestone' })
    await expect(input).toHaveFocus()
    await userEvent.clear(input)
    await userEvent.keyboard('{Enter}{Tab}')
    await expect(input).toHaveFocus()
    await expect(input).toHaveAccessibleDescription('Milestone is required')
    const outside = canvas.getByRole('textbox', { name: 'Failure message' })
    await userEvent.click(outside)
    await expect(outside).toHaveFocus()
    await expect(input).toHaveValue('')
    await userEvent.tab({ shift: true })
    await expect(input).toHaveFocus()
    await userEvent.keyboard('Alpha{Tab}')
    await expect(grid).toHaveFocus()
    await expect(milestone).toHaveTextContent('Alpha')
    await expect(milestone).toHaveAttribute('aria-busy', 'true')
    await userEvent.keyboard('{F2}')
    await expect(grid).toHaveFocus()
    await userEvent.click(delay)
    await waitFor(async () => {
      await expect(milestone).not.toHaveAttribute('aria-busy', 'true')
    })
    await userEvent.click(delay)
    await userEvent.click(failure)
    await userEvent.click(milestone)
    await userEvent.keyboard('Beta{Enter}')
    await expect(milestone).toHaveTextContent('Beta')
    await expect(grid).toHaveFocus()
    await userEvent.click(delay)
    await waitFor(async () => {
      await expect(milestone).toHaveTextContent('Alpha')
      await expect(canvas.getByRole('status')).toHaveTextContent(
        'WEB-1001, Milestone: Save failed',
      )
    })

    const change = (name: string) =>
      fireEvent.click(canvas.getByRole('button', { name }))
    const discard = async (name: string) => {
      await change(name)
      await expect(grid).toHaveFocus()
      await expect(within(grid).queryByRole('textbox')).toBeNull()
      await expect(canvas.getByRole('status')).toHaveTextContent(
        'Edits to Milestone were discarded',
      )
    }
    await userEvent.click(within(row).getByText('WEB-1001'))
    await userEvent.keyboard('{ArrowLeft}{Enter}Draft')
    const draft = within(grid).getByRole('textbox', { name: 'Milestone' })
    // A server event arrives without a pointer press taking focus from the editor.
    await change('Update the first milestone')
    await expect(draft).toHaveFocus()
    await expect(draft).toHaveValue('Draft')
    await expect(draft).toHaveAccessibleDescription(
      'The milestone changed while you were editing.',
    )
    await discard('Replace results')
    await expect(milestone).toHaveTextContent('Launch')
    await userEvent.keyboard('{Enter}Review')
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
    await discard('Lock the first row')
    await expect(milestone).toHaveTextContent('Launch')
    await expect(milestone).toHaveAttribute('aria-readonly', 'true')
    await userEvent.keyboard('{Enter}')
    await expect(grid).toHaveFocus()
    await change('Unlock the first row')
    await userEvent.keyboard('{Enter}Planning')
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement()
    await discard('Remove the first row')
    await expect(canvas.queryByText('WEB-1001')).toBeNull()
    await change('Restore the first row')
    const restored = canvas.getByRole('row', { name: /WEB-1001/ })
    await expect(within(restored).getByText('Launch')).toBeVisible()
  },
}
export const Empty: Story = {
  args: { example: 'empty' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    await expect(canvas.getByRole('grid')).toHaveAttribute('aria-rowcount', '1')
    await expect(canvas.getAllByRole('row')).toHaveLength(1)
    await expect(canvas.getByText('No work items')).toBeVisible()
  },
}
