import {
  Board as WorkBoard,
  type BoardCard,
  type BoardColumn,
  type BoardFact,
  type BoardList,
  type BoardLane,
  type BoardMove,
  type BoardProps,
} from '@aster/board'
import { isSelected } from '@aster/grid'
import { useMessages } from '@aster/i18n/stories'
import { useViewLabels } from '@aster/work-items'
import {
  Scope,
  addDays,
  Toaster,
  useListFocus,
  useToast,
  type ToastMessage,
  ViewFrame,
} from '@aster/ui'
import { ViewToolbar, type ViewQuery } from '@aster/view-query'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react'
import { expect, waitFor } from 'storybook/test'
import { useDateConfig } from './date-examples'
import { formArgs, popupGone, type FormArgs } from './form-examples'
import { bulkActions, useRowSelection } from './grid-selection'
import { ItemDrawer } from './item-drawer'
import { OpenedPanel } from './opened-panel'
import { StoryLocale } from './story-locale'
import { useFields } from './view-examples'
import {
  boardListKey,
  boardRequests,
  boardResult,
  locateCard,
  requestBoard,
  type WorkItem,
} from './view-query-server'

type Args = FormArgs & {
  example:
    | 'board'
    | 'loading'
    | 'narrow'
    | 'toolbar'
    | 'moving'
    | 'sorted'
    | 'lanes'
    | 'detail'
    | 'opened'
    | 'opened-lanes'
}
type CardWindow = { list: BoardList; cards: Map<number, BoardCard> }
type MoveRequest = {
  move: BoardMove
  settle: (result: 'accepted' | 'refused') => void
  visible: ReadonlySet<string>
  query: ViewQuery
}

function useBoardSource(locale: FormArgs['locale'], lanes: boolean) {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const { fields, people: team, statuses, labels } = useFields(true)
  const [server] = useState(() => {
    const people = lanes
      ? [
          { id: 'ava', label: t('boardAva') },
          { id: 'ben', label: t('boardBen') },
          { id: 'cleo', label: t('boardCleo') },
          { id: 'drew', label: t('boardDrew') },
          { id: 'eve', label: t('boardEve') },
          ...Array.from({ length: 115 }, (_, i) => {
            const id = String(i + 1).padStart(3, '0')
            return { id, label: t('boardMember', { id }) }
          }),
        ]
      : team
    const titles = [
      t('boardLongTitle'),
      t('gridReports'),
      t('gridDashboard'),
      t('gridExport'),
      t('boardSync'),
      t('gridSearch'),
      t('gridFilters'),
      t('gridAccess'),
      t('gridShortcuts'),
      t('gridPlan'),
      t('gridDigest'),
      t('gridLocales'),
      t('gridInvite'),
      t('boardTitle'),
      t('gridCharts'),
      t('gridRoles'),
      t('gridDefaults'),
    ]
    const types = [
      'requirement',
      'task',
      'defect',
      'version',
      'chart',
      'iteration',
      'topic',
      'home',
    ] as const
    const assignments = lanes
      ? [...people.map((person) => person.id), undefined].flatMap(
          (owner, index) => [
            ...Array.from({ length: owner === 'eve' ? 400 : 1 }, () => ({
              owner,
              status: 'active',
            })),
            { owner, status: 'planned' },
            { owner, status: index % 6 === 2 ? 'done' : 'review' },
            { owner, status: index % 6 === 5 ? 'review' : 'done' },
          ],
        )
      : undefined
    const rows = Array.from(
      { length: assignments?.length ?? 4036 },
      (_, i): WorkItem => {
        const id = String(i + 1)
        const assignment = assignments?.at(i)
        const owner = assignment ? assignment.owner : people.at((i * 3) % 5)?.id
        const tag = labels.at(i % labels.length)
        return {
          id,
          key: t('gridRecord', { id }),
          title: titles.at(i % titles.length) ?? t('gridPlan'),
          status: [
            assignment?.status ??
              (i < 4000
                ? 'active'
                : i < 4007
                  ? 'planned'
                  : i < 4013
                    ? 'review'
                    : 'done'),
          ],
          owner: owner === undefined ? [] : [owner],
          labels: tag && i % 3 !== 1 ? [tag.id] : [],
          estimate: i % 2 === 0 ? String(((i % 5) + 1) * 2) : undefined,
          due: i % 4 === 2 ? undefined : addDays(dates.today, (i % 10) - 2),
        }
      },
    )
    const context = {
      today: dates.today,
      weekStartsOn: dates.weekStartsOn,
      locale,
      people,
      statuses,
      labels,
      me: team[0].id,
      blank: t('gridBlank'),
      countLabel: (count: number) => t('gridItems', { count }),
      joinLabels: (first: string, second: string) =>
        t('viewValues', { first, second }),
    }
    function person(id: string | undefined) {
      const choice = people.find((p) => p.id === id)
      return choice
        ? {
            memberId: choice.id,
            name: choice.label,
            agent: 'agent' in choice,
          }
        : undefined
    }
    function card(row: WorkItem): BoardCard {
      const i = Number(row.id) - 1
      const options = labels.filter((label) => row.labels.includes(label.id))
      const facts: BoardFact[] = []
      if (options.length)
        facts.push({
          field: t('gridTags'),
          icon: 'Bookmark',
          content: {
            kind: 'options',
            options,
            overflowText: (count) => t('gridMore', { count }),
            overflowLabel: (count) => t('gridMoreLabel', { count }),
          },
        })
      if (row.estimate !== undefined)
        facts.push({
          field: t('gridEstimate'),
          icon: 'Hash',
          content: {
            kind: 'number',
            text: t('gridHours', { count: Number(row.estimate) }),
          },
        })
      const owner = person(row.owner[0])
      return {
        id: row.id,
        title: row.title,
        key: row.key,
        type: types.at(i % types.length) ?? types[0],
        priority:
          i % 4 === 0
            ? { label: t('gridHigh'), hue: 'orange' }
            : i % 4 === 2
              ? { label: t('gridMedium'), hue: 'gray' }
              : undefined,
        facts,
        person: owner ?? null,
        agentText:
          owner?.agent === true && row.status[0] === 'active'
            ? t('boardRun')
            : undefined,
        note: row.due
          ? row.due.day < dates.today.day && row.status[0] !== 'done'
            ? {
                tone: 'destructive',
                text: t('gridLate', { count: dates.today.day - row.due.day }),
              }
            : { text: t('gridDate', { day: row.due.day }) }
          : undefined,
      }
    }
    function mark(field: string, id: string): BoardColumn['mark'] {
      const choice = statuses.find((x) => x.id === id)
      if (choice) return { kind: 'option', hue: choice.hue }
      const owner = person(id)
      if (owner) return { kind: 'person', ...owner }
      if (field === 'owner') return { kind: 'unassigned' }
      const source = fields.find((x) => x.id === field)
      return source ? { kind: 'icon', icon: source.icon } : undefined
    }
    function cardWindow(
      list: BoardList,
      items: readonly WorkItem[],
      start: number,
      old?: CardWindow,
    ): CardWindow {
      const cards = new Map(
        items.map((row, offset) => {
          const index = start + offset
          const previous = old?.cards.get(index)
          return [
            index,
            previous?.id === row.id ? previous : card(row),
          ] as const
        }),
      )
      return { list, cards }
    }
    const errors = {
      forbidden: t('boardForbidden'),
      unavailable: t('boardUnavailable'),
      reviewer: t('toastReviewer'),
      changed: t('boardChanged'),
    }
    function refusal(
      reason: keyof typeof errors,
      ids: readonly string[],
    ): ToastMessage {
      const [id = ''] = ids
      return {
        tone: 'destructive',
        title:
          ids.length === 1
            ? t('boardNotMoved', { record: t('gridRecord', { id }) })
            : t('boardManyNotMoved', { count: ids.length }),
        detail: errors[reason],
      }
    }
    return {
      rows,
      unassigned: t('boardUnassigned'),
      context,
      statuses,
      cardWindow,
      card,
      mark,
      errors,
      refusal,
    }
  })
  return { dates, fields, server }
}

function Example({ locale, example }: Pick<Args, 'locale' | 'example'>) {
  const t = useMessages()
  const swimlanes = example === 'lanes' || example === 'opened-lanes'
  const detail = example === 'detail'
  const [focusRequest, setRequest] = useState<object>()
  const [visible, setVisible] = useState(false)
  const withPanel = detail || example === 'opened' || example === 'opened-lanes'
  const [opened, setOpened] = useState<string>()
  const focus = useListFocus()
  const { dates, fields, server } = useBoardSource(locale, swimlanes)
  const labels = useViewLabels()
  const [boardLabels] = useState<BoardProps['labels']>(() => ({
    addItem: example === 'loading' ? t('itemsNew') : undefined,
    showMore: (count) => t('boardShowMore', { count }),
    loading: t('boardLoading'),
    unassigned: t('boardUnassigned'),
    empty: t('boardEmpty'),
    add: (column) => t('boardAdd', { column }),
    expand: (column) => t('boardExpand', { column }),
    collapse: (column) => t('boardCollapse', { column }),
    count: (count, limit) =>
      limit === undefined
        ? t('badgeCount', { count })
        : t('boardLimit', { count, limit }),
    overLimit: (count, limit) =>
      t('boardExceeded', { count, over: count - limit }),
  }))
  const [query, setQuery] = useState<ViewQuery>({
    text: '',
    filter: { match: 'all', items: [] },
    sort:
      example === 'sorted'
        ? [{ fieldId: 'estimate', direction: 'ascending' }]
        : [],
    group: swimlanes ? ['status', 'owner'] : [],
  })
  const [rows, setRows] = useState(server.rows)
  const [queue, setQueue] = useState<readonly MoveRequest[]>([])
  const request = queue[0]
  const { show } = useToast()
  const [requests] = useState(() =>
    boardRequests(
      example === 'board' ||
        example === 'loading' ||
        example === 'moving' ||
        example === 'sorted',
    ),
  )
  useEffect(() => requests.clear, [requests])
  const [answer, setAnswer] = useState(() => ({
    query,
    rows,
    result: boardResult(rows, query, server.context),
    windows: new Map<string, CardWindow>(),
    receipt: new Map<string, CardWindow>(),
  }))
  useEffect(() => {
    if (!request && query === answer.query && rows === answer.rows) return
    const change = request
      ? boardResult(rows, request.query, server.context).move(request.move)
      : rows
    const nextRows = typeof change === 'string' ? rows : change
    return requestBoard(nextRows, query, server.context, (result) => {
      if (request && typeof change === 'string')
        show(server.refusal(change, request.move.cardIds))
      setRows(nextRows)
      if (request) {
        setQueue((current) => current.slice(1))
        request.settle(typeof change === 'string' ? 'refused' : 'accepted')
      }
      setAnswer((previous) => {
        const windows = new Map<string, CardWindow>()
        const receipt = new Map<string, CardWindow>()
        if (query === previous.query) {
          for (const [id, old] of previous.windows) {
            const { list, cards } = old
            const start = Math.min(...cards.keys())
            const items = result.read(list, start, start + cards.size)
            if (items.length)
              windows.set(id, server.cardWindow(list, items, start, old))
          }
          // Reconcile the visible cards even if the pending order shifted the window.
          if (request)
            result.locate(request.visible, (list, index, row) => {
              const id = boardListKey(list)
              if (windows.get(id)?.cards.has(index) === true) return
              const cards =
                receipt.get(id)?.cards ?? new Map<number, BoardCard>()
              cards.set(index, server.card(row))
              receipt.set(id, { list, cards })
            })
        }
        return { query, rows: nextRows, result, windows, receipt }
      })
    })
  }, [query, answer.query, rows, answer.rows, server, request, show])
  const resultKey = JSON.stringify(answer.query)
  const { result, windows, receipt } = answer
  const order = useMemo(() => {
    if (!withPanel) return []
    return (result.lanes ?? [undefined]).flatMap((lane) =>
      result.columns.flatMap(({ id: columnId, count }) => {
        const list = lane ? { columnId, laneId: lane.id } : { columnId }
        return result.read(list, 0, count).map((row, index) => ({
          row,
          position: { ...list, index },
        }))
      }),
    )
  }, [result, withPanel])
  const openedIndex = order.findIndex(({ row }) => row.id === opened)
  const current = openedIndex < 0 ? undefined : order.at(openedIndex)
  const related = order.at(openedIndex === 0 ? -1 : 0)?.row
  const status = server.statuses.find((s) => s.id === current?.row.status[0])
  if (current && !status) throw Error('UNKNOWN_BOARD_STATUS')
  function step(direction: number) {
    const index = openedIndex + direction
    const next = index < 0 ? undefined : order.at(index)
    if (!next) return
    return () => {
      setOpened(next.row.id)
    }
  }
  function close() {
    setOpened(undefined)
    focus.focus()
  }
  const pending = useMemo(() => {
    const cards = new Map<string, Map<number, WorkItem>>()
    const positions = new Map<string, BoardList & { index: number }>()
    const ids = new Set<string>()
    for (const { move } of queue) {
      for (const id of move.cardIds) ids.add(id)
      const { place } = move
      if (place.kind === 'between') {
        if (place.before !== undefined) ids.add(place.before)
        if (place.after !== undefined) ids.add(place.after)
      }
    }
    if (ids.size)
      result.locate(ids, (list, index, row) => {
        positions.set(row.id, { ...list, index })
        const key = boardListKey(list)
        const items = cards.get(key) ?? new Map<number, WorkItem>()
        items.set(index, row)
        cards.set(key, items)
      })
    return { positions, cards }
  }, [result, queue])
  const [collapsed, setCollapsed] = useState(() => new Set(['done']))
  const [closedLanes, setClosedLanes] = useState(
    () => new Set(swimlanes ? ['cleo'] : []),
  )
  const onLaneToggle = useCallback((id: string) => {
    setClosedLanes((previous) => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])
  const [notice, report] = useState('')
  const { selection, onSelectionChange } = useRowSelection(resultKey)
  function markDone() {
    setRows(
      rows.map((row) =>
        isSelected(selection, row.id) ? { ...row, status: ['done'] } : row,
      ),
    )
  }
  const onRangeChange = useCallback(
    (list: BoardList, start: number, end: number) => {
      const id = boardListKey(list)
      requests.request(id, start === end, () => {
        setAnswer((prev) => {
          if (prev.query !== answer.query) return prev
          const items = prev.result.read(list, start, end)
          const old = prev.windows.get(id)
          if (!items.length && !old) return prev
          const next = new Map(prev.windows)
          if (!items.length) next.delete(id)
          else next.set(id, server.cardWindow(list, items, start, old))
          return { ...prev, windows: next }
        })
      })
    },
    [answer.query, requests, server],
  )
  const getCard = useCallback(
    (list: BoardList, index: number) => {
      const id = boardListKey(list)
      const card =
        windows.get(id)?.cards.get(index) ?? receipt.get(id)?.cards.get(index)
      if (card) return card
      // A moved card can be outside its source window when its destination mounts.
      const row = pending.cards.get(id)?.get(index)
      if (row) return server.card(row)
    },
    [windows, receipt, pending, server],
  )
  const columns = useMemo(
    () =>
      result.columns.map((c): BoardColumn => {
        const mark = server.mark(result.field, c.id)
        return {
          ...c,
          title: mark?.kind === 'unassigned' ? server.unassigned : c.title,
          collapsed: collapsed.has(c.id),
          addable: c.id !== 'done',
          limit: c.id === 'review' ? 4 : undefined,
          mark,
        }
      }),
    [collapsed, result, server],
  )
  const lanes = useMemo(() => {
    const { laneField } = result
    if (laneField === undefined) return
    return result.lanes?.map((lane): BoardLane => {
      const mark = server.mark(laneField, lane.id)
      return {
        ...lane,
        title: mark?.kind === 'unassigned' ? server.unassigned : lane.title,
        collapsed: closedLanes.has(lane.id),
        addable: lane.id !== 'drew',
        mark,
      }
    })
  }, [closedLanes, result, server])
  const sortedFields = answer.query.sort.flatMap(({ fieldId }) =>
    fields.filter((field) => field.id === fieldId).map((field) => field.label),
  )
  const moving: BoardProps['moving'] =
    swimlanes ||
    withPanel ||
    example === 'moving' ||
    example === 'sorted' ||
    example === 'toolbar'
      ? {
          order: sortedFields.length ? 'sorted' : 'manual',
          targets: (_, signal) => result.targets(server.errors, signal),
          onMove(move, settle) {
            const visible = new Set<string>()
            for (const { cards } of windows.values())
              for (const card of cards.values()) visible.add(card.id)
            for (const id of move.cardIds)
              if (locateCard(receipt, id)) visible.add(id)
            setQueue((current) => [
              ...current,
              { move, settle, visible, query: answer.query },
            ])
          },
          labels: {
            moveTo: t('boardMoveTo'),
            up: t('reorderUp'),
            down: t('reorderDown'),
            sortedBy: sortedFields.length
              ? t('boardSorted', {
                  fields: sortedFields.reduce(server.context.joinLabels),
                })
              : '',
            pending: t('boardMoving'),
            moved({ key, count }, { column, lane }) {
              const record = count > 1 ? t('gridItems', { count }) : key
              if (column === undefined)
                return t('boardMovedLane', { record, lane })
              if (lane === undefined) return t('boardMoved', { record, column })
              return t('boardMovedBoth', { record, column, lane })
            },
          },
        }
      : undefined
  const shared: Omit<BoardProps, 'lanes' | 'onLaneToggle'> = {
    opened: detail && !visible ? undefined : opened,
    focusRef: withPanel ? focus.attach : undefined,
    moving,
    label: t('boardLabel'),
    columns,
    resultKey,
    itemCount: result.itemCount,
    getCard,
    cardIds: result.cardIds,
    locateCard: (id) =>
      locateCard(windows, id) ??
      locateCard(receipt, id) ??
      pending.positions.get(id) ??
      (id === opened ? current?.position : undefined),
    onRangeChange,
    onColumnToggle: (id) => {
      const next = new Set(collapsed)
      if (!next.delete(id)) next.add(id)
      setCollapsed(next)
    },
    onOpen: (id) => {
      if (detail) {
        if (opened === id) setRequest({})
        setVisible(true)
      }
      if (withPanel) setOpened(id)
      else report(t('gridOpened', { title: t('gridRecord', { id }) }))
    },
    onAdd: ({ columnId, laneId }) => {
      const group =
        laneId === undefined
          ? columns.find((c) => c.id === columnId)
          : lanes?.find((lane) => lane.id === laneId)
      if (group) report(t('boardAdd', { column: group.title }))
      if (swimlanes || example === 'board' || example === 'moving') {
        const person = server.context.people.find((p) => p.id === laneId)
        const itemId = String(rows.length + 1)
        setRows([
          {
            id: itemId,
            key: t('gridRecord', { id: itemId }),
            title: t('boardTitle'),
            status: [columnId ?? 'active'],
            estimate: '2',
            owner: swimlanes ? (person ? [person.id] : []) : ['release'],
            labels: server.context.labels.map((label) => label.id),
          },
          ...rows,
        ])
      }
    },
    selection,
    onSelectionChange,
    bulkBar: bulkActions(
      t,
      selection,
      result.itemCount,
      report,
      undefined,
      example === 'board' || example === 'moving' ? markDone : undefined,
    ),
    labels: boardLabels,
  }
  return (
    <ViewFrame
      edgeToEdge
      narrow={example === 'narrow'}
      footer={
        current && detail && status && related ? (
          <ItemDrawer
            open={visible}
            onOpenChange={setVisible}
            focusRequest={focusRequest}
            returnFocus={focus.ref}
            title={current.row.title}
            status={status}
            record={current.row.key}
            milestone={t('gridBeta')}
            related={{
              title: [related.key, related.title].join(' '),
              open: () => {
                setOpened(related.id)
              },
            }}
          />
        ) : (
          current && (
            <OpenedPanel
              title={[current.row.key, current.row.title].join(' ')}
              previous={step(-1)}
              next={step(1)}
              close={close}
            />
          )
        )
      }
      toolbar={
        example === 'toolbar' ? (
          <ViewToolbar
            label={t('viewToolbar')}
            fields={fields}
            query={query}
            onQueryChange={setQuery}
            labels={labels}
            dates={dates}
            maxConditions={8}
            busy={query !== answer.query}
          />
        ) : undefined
      }
    >
      {lanes ? (
        <WorkBoard {...shared} lanes={lanes} onLaneToggle={onLaneToggle} />
      ) : (
        <WorkBoard {...shared} />
      )}
      {notice && <output>{notice}</output>}
    </ViewFrame>
  )
}

function Notifications({ children }: { children: ReactNode }) {
  const t = useMessages()
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      {children}
    </Toaster>
  )
}

function BoardStory({ theme, density, locale, example }: Args) {
  return (
    <StoryLocale locale={locale}>
      <Scope theme={theme} density={density}>
        <Notifications>
          <Example locale={locale} example={example} key={locale + example} />
        </Notifications>
      </Scope>
    </StoryLocale>
  )
}
const meta = {
  title: 'UI/Board',
  parameters: { layout: 'fullscreen' },
  component: BoardStory,
  args: formArgs,
} satisfies Meta<typeof BoardStory>
export default meta
type Story = StoryObj<typeof meta>

export const Board: Story = {
  args: { example: 'board' },
  play: async ({ canvas, userEvent }) => {
    const first = await canvas.findByRole('option', { name: /WEB-1\b/ })
    await userEvent.click(canvas.getByText('WEB-1'))
    await expect(
      canvas.getByText(/WEB-1/, { selector: 'output' }),
    ).toBeVisible()
    await userEvent.keyboard(' ')
    await expect(first).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Escape}')
    await expect(first).toHaveAttribute('aria-selected', 'false')
  },
}
export const Loading: Story = {
  args: { example: 'loading' },
  play: async ({ canvas, userEvent }) => {
    await expect(
      await canvas.findByRole('option', { name: /WEB-1\b/ }),
    ).toBeVisible()
    const [create] = canvas.getAllByText(/^(New item|新建)$/)
    if (!create) throw Error('BOARD_ADD')
    await userEvent.click(create)
    await expect(
      canvas.getByText(/In progress|进行中/, { selector: 'output' }),
    ).toBeVisible()
  },
}
export const Narrow: Story = {
  args: { example: 'narrow' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText('WEB-1'))
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(async () => {
      await expect(canvas.getAllByRole('listbox')[1]).toHaveFocus()
    })
  },
}
export const WithToolbar: Story = {
  args: { example: 'toolbar' },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.type(canvas.getByRole('searchbox'), 'WEB-4013{Enter}')
    await waitFor(async () => {
      await expect(canvas.getAllByRole('option')).toHaveLength(1)
    })
    await expect(canvas.getByRole('option')).toHaveAccessibleName(/WEB-4013/)
    await userEvent.keyboard('{Control>}')
    await userEvent.click(canvas.getByText('WEB-4013'))
    await userEvent.keyboard('{/Control}{Escape}m')
    await userEvent.click(
      await canvas.findByRole('menuitem', {
        name: args.locale === 'zh-CN' ? '待开始' : 'Planned',
      }),
    )
    await expect(
      await canvas.findByRole('listbox', { name: /^(Planned|待开始)/ }),
    ).toHaveTextContent('WEB-4013')
    await canvas.findByText(/WEB-4013.*(Planned|待开始)/)
    // The columns are lists too.
    await popupGone(canvas, ['menu'])
  },
}

export const Swimlanes: Story = {
  args: { example: 'lanes' },
  play: async ({ canvas, userEvent }) => {
    const first = await canvas.findByRole('option', { name: /^WEB-1\b/ })
    await userEvent.click(first)
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(async () => {
      await expect(
        canvas.getByRole('button', { name: /Ava|艾娃/, expanded: true }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{ArrowLeft}')
    await expect(canvas.queryByRole('option', { name: /^WEB-1\b/ })).toBeNull()
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    await expect(
      await canvas.findByRole('listbox', {
        name: /In progress Ava|进行中 艾娃/,
      }),
    ).toHaveFocus()
  },
}

export const Opened: Story = { args: { example: 'opened' } }
export const OpenedLanes: Story = { args: { example: 'opened-lanes' } }

export const Moving: Story = {
  args: { example: 'moving' },
  play: async ({ canvas, userEvent }) => {
    await canvas.findByText('WEB-1')
    await userEvent.tab()
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await canvas.findByText(/WEB-1.*(In progress|进行中)/)
    const first = await canvas.findByRole('option', { name: /^WEB-2\b/ })
    await expect(canvas.getAllByRole('option')[0]).toBe(first)
    await expect(canvas.getAllByRole('option')[1]).toHaveAccessibleName(
      /^WEB-1\b/,
    )
  },
}

export const MovingSorted: Story = {
  args: { example: 'sorted' },
  play: async ({ canvas, userEvent, args }) => {
    await canvas.findByText('WEB-1')
    await userEvent.tab()
    await userEvent.keyboard('m')
    await canvas.findByText(
      args.locale === 'zh-CN'
        ? '只有项目负责人可以将工作项标为阻塞。'
        : 'Only a project lead can block items.',
    )
    await expect(
      canvas.queryByRole('menuitem', {
        name: args.locale === 'zh-CN' ? '下移' : 'Move down',
      }),
    ).toBeNull()
    await userEvent.click(
      canvas.getByRole('menuitem', {
        name: args.locale === 'zh-CN' ? '待开始' : 'Planned',
      }),
    )
    await canvas.findByText(/WEB-1.*(Planned|待开始)/)
    await expect(
      canvas.getByRole('listbox', { name: /^(Planned|待开始)/ }),
    ).toHaveTextContent('WEB-1')
    // The columns are lists too.
    await popupGone(canvas, ['menu'])
  },
}
