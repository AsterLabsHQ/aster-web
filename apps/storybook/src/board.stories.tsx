import {
  Board as WorkBoard,
  type BoardCard,
  type BoardColumn,
  type BoardFact,
  type BoardMove,
  type BoardProps,
} from '@aster/board'
import { isSelected } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { Scope, addDays, Toaster, useToast, type ToastMessage } from '@aster/ui'
import { ViewFrame } from '@aster/ui/foundations'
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
import { formArgs, type FormArgs } from './form-examples'
import { bulkActions, useRowSelection } from './grid-selection'
import { StoryLocale } from './story-locale'
import { useFields, useLabels } from './view-examples'
import {
  boardRequests,
  boardResult,
  locateCard,
  requestBoard,
  type WorkItem,
} from './view-query-server'

type Args = FormArgs & {
  example: 'board' | 'loading' | 'narrow' | 'toolbar' | 'moving' | 'sorted'
}
type CardWindow = ReadonlyMap<number, BoardCard>
type MoveRequest = {
  move: BoardMove
  settle: (result: 'accepted' | 'refused') => void
  visible: ReadonlySet<string>
  query: ViewQuery
}

function useBoardSource(locale: FormArgs['locale']) {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const { fields, people, statuses, labels } = useFields(true)
  const [server] = useState(() => {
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
    const rows = Array.from({ length: 4036 }, (_, i): WorkItem => {
      const id = String(i + 1)
      const person = people.at((i * 3) % 5)
      const tag = labels.at(i % labels.length)
      return {
        id,
        key: t('gridRecord', { id }),
        title: titles.at(i % titles.length) ?? t('gridPlan'),
        status: [
          i < 4000
            ? 'active'
            : i < 4007
              ? 'planned'
              : i < 4013
                ? 'review'
                : 'done',
        ],
        owner: person ? [person.id] : [],
        labels: tag && i % 3 !== 1 ? [tag.id] : [],
        estimate: i % 2 === 0 ? String(((i % 5) + 1) * 2) : undefined,
        due: i % 4 === 2 ? undefined : addDays(dates.today, (i % 10) - 2),
      }
    })
    const context = {
      today: dates.today,
      weekStartsOn: dates.weekStartsOn,
      locale,
      people,
      statuses,
      labels,
      me: people[0].id,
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
      items: readonly WorkItem[],
      start: number,
      old?: CardWindow,
    ): CardWindow {
      return new Map(
        items.map((row, offset) => {
          const index = start + offset
          const previous = old?.get(index)
          return [index, previous?.id === row.id ? previous : card(row)]
        }),
      )
    }
    const errors = {
      forbidden: t('boardForbidden'),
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
      context,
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
  const { dates, fields, server } = useBoardSource(locale)
  const labels = useLabels()
  const [query, setQuery] = useState<ViewQuery>({
    text: '',
    filter: { match: 'all', items: [] },
    sort:
      example === 'sorted'
        ? [{ fieldId: 'estimate', direction: 'ascending' }]
        : [],
    group: [],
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
    receipt: new Map<string, Map<number, BoardCard>>(),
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
        const receipt = new Map<string, Map<number, BoardCard>>()
        if (query === previous.query) {
          for (const [id, cards] of previous.windows) {
            const start = Math.min(...cards.keys())
            windows.set(
              id,
              server.cardWindow(
                result.read(id, start, start + cards.size),
                start,
                cards,
              ),
            )
          }
          // Reconcile the visible cards even if the pending order shifted the window.
          if (request)
            result.locate(request.visible, (id, index, row) => {
              if (windows.get(id)?.has(index) === true) return
              const cards = receipt.get(id) ?? new Map<number, BoardCard>()
              cards.set(index, server.card(row))
              receipt.set(id, cards)
            })
        }
        return { query, rows: nextRows, result, windows, receipt }
      })
    })
  }, [query, answer.query, rows, answer.rows, server, request, show])
  const resultKey = JSON.stringify(answer.query)
  const { result, windows, receipt } = answer
  const pendingPositions = useMemo(() => {
    const positions = new Map<string, { columnId: string; index: number }>()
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
      result.locate(ids, (columnId, index, row) =>
        positions.set(row.id, { columnId, index }),
      )
    return positions
  }, [result, queue])
  const [collapsed, setCollapsed] = useState(() => new Set(['done']))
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
    (id: string, start: number, end: number) => {
      requests.request(id, start === end, () => {
        setAnswer((prev) => {
          if (prev.query !== answer.query) return prev
          const items = prev.result.read(id, start, end)
          const old = prev.windows.get(id)
          const next = new Map(prev.windows)
          if (!items.length) next.delete(id)
          else next.set(id, server.cardWindow(items, start, old))
          return { ...prev, windows: next }
        })
      })
    },
    [answer.query, requests, server],
  )
  const getCard = useCallback(
    (id: string, index: number) =>
      windows.get(id)?.get(index) ?? receipt.get(id)?.get(index),
    [windows, receipt],
  )
  const columns = result.columns.map((c): BoardColumn => {
    const mark = server.mark(result.field, c.id)
    return {
      ...c,
      title: mark?.kind === 'unassigned' ? t('boardUnassigned') : c.title,
      collapsed: collapsed.has(c.id),
      addable: c.id !== 'done',
      limit: c.id === 'review' ? 4 : undefined,
      mark,
    }
  })
  const sortedFields = answer.query.sort.flatMap(({ fieldId }) =>
    fields.filter((field) => field.id === fieldId).map((field) => field.label),
  )
  const moving: BoardProps['moving'] =
    example === 'moving' || example === 'sorted' || example === 'toolbar'
      ? {
          order: sortedFields.length ? 'sorted' : 'manual',
          targets: (_, signal) =>
            result.targets(server.errors.forbidden, signal),
          onMove(move, settle) {
            const visible = new Set<string>()
            for (const cards of windows.values())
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
            moved: (record, column) => t('boardMoved', { record, column }),
          },
        }
      : undefined
  return (
    <ViewFrame
      edgeToEdge
      narrow={example === 'narrow'}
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
      <WorkBoard
        moving={moving}
        label={t('boardLabel')}
        columns={columns}
        resultKey={resultKey}
        getCard={getCard}
        cardIds={result.cardIds}
        locateCard={(id) =>
          locateCard(windows, id) ??
          locateCard(receipt, id) ??
          pendingPositions.get(id)
        }
        onRangeChange={onRangeChange}
        onColumnToggle={(id) => {
          const next = new Set(collapsed)
          if (!next.delete(id)) next.add(id)
          setCollapsed(next)
        }}
        onOpen={(id) => {
          report(t('gridOpened', { title: t('gridRecord', { id }) }))
        }}
        onAdd={(id) => {
          const column = columns.find((c) => c.id === id)
          if (column) report(t('boardAdd', { column: column.title }))
          if (example === 'board' || example === 'moving') {
            const itemId = String(rows.length + 1)
            setRows([
              {
                id: itemId,
                key: t('gridRecord', { id: itemId }),
                title: t('boardTitle'),
                status: [id],
                estimate: '2',
                owner: ['release'],
                labels: server.context.labels.map((label) => label.id),
              },
              ...rows,
            ])
          }
        }}
        selection={selection}
        onSelectionChange={onSelectionChange}
        bulkBar={bulkActions(
          t,
          selection,
          result.itemCount,
          report,
          undefined,
          example === 'board' || example === 'moving' ? markDone : undefined,
        )}
        labels={{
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
        }}
      />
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
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('option', { name: /WEB-1\b/ }),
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
  },
}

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
  },
}
