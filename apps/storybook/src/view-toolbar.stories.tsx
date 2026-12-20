import { Grid, type GridColumn, type CellContent } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { Button, Scope, addDays, formatCalendarDate } from '@aster/ui'
import { FormFrame } from '@aster/ui/foundations'
import {
  ViewToolbar,
  type ViewQuery,
  type ViewFilter,
  type ViewQueryLabels,
  type ViewField,
} from '@aster/view-query'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import { useDateConfig } from './date-examples'
import {
  formArgs,
  popupGone,
  useFormChoices,
  type FormArgs,
} from './form-examples'
import { useRowSelection } from './grid-selection'
import { usePanelLabels } from './panel-labels'
import { StoryLocale, useCountFormat, useRangeLabels } from './story-locale'
import { requestRows, type WorkItem } from './view-query-server'

type Args = FormArgs & { example: 'grid' | 'panel' | 'narrow' | 'unknown' }

function useLabels(): ViewQueryLabels {
  const t = useMessages()
  return {
    ...usePanelLabels(),
    filter: t('buttonGhost'),
    filterCount: (count) => t('viewCount', { count }),
    searchLabel: t('viewSearch'),
    searchPlaceholder: t('viewPlaceholder'),
    busy: t('viewBusy'),
    or: t('viewOr'),
    moreText: (count) => t('gridMore', { count }),
    moreLabel: (count) => t('viewMore', { count }),
    groupCount: (match, count) =>
      match === 'all' ? t('viewAll', { count }) : t('viewAny', { count }),
    valueCount: (op, count, first) =>
      first !== undefined && op === 'anyOf'
        ? t('viewAnyNamed', { first, count })
        : op === 'anyOf'
          ? t('viewAnyOf', { count })
          : op === 'noneOf'
            ? t('viewNoneOf', { count })
            : t('viewAllOf', { count }),
    chipIs: t('panelIs'),
    chipIsNot: t('panelIsNot'),
    rollingDays: (kind, count) =>
      kind === 'last' ? t('viewLast', { count }) : t('viewNext', { count }),
    joinValues: ([first = '', second]) =>
      second === undefined ? first : t('viewValues', { first, second }),
    formatNumber: (number) => t('viewNumber', { number }),
    countText: (count) => t('badgeCount', { count }),
    removeChip: (label) => t('tagRemove', { label }),
  }
}

function status(id: string) {
  return {
    id: 's',
    fieldId: 'status',
    operator: 'anyOf',
    values: [{ kind: 'id', id }],
  } as const
}

function initialFilter(example: Args['example'], text: string): ViewFilter {
  switch (example) {
    case 'grid':
      return { match: 'all', items: [] }
    case 'unknown':
      return {
        match: 'any',
        items: [
          { id: 'u', fieldId: 'retired', operator: 'notEmpty' },
          status('retired'),
        ],
      }
    case 'panel':
    case 'narrow':
      return {
        match: 'all',
        items: [
          status('active'),
          { id: 't', fieldId: 'title', operator: 'contains', text },
          { id: 'e', fieldId: 'estimate', operator: 'gte', number: '3' },
          {
            id: 'g',
            match: 'any',
            conditions: [
              {
                id: 'p',
                fieldId: 'owner',
                operator: 'anyOf',
                values: [{ kind: 'me' }],
              },
              {
                id: 'd',
                fieldId: 'due',
                operator: 'within',
                period: { kind: 'calendar', unit: 'week', offset: 0 },
              },
            ],
          },
        ],
      }
  }
}

function useFields() {
  const t = useMessages()
  const { people, statuses } = useFormChoices()
  const labels = [
    { kind: 'option', id: 'web', hue: 'blue', label: t('gridWeb') },
    { kind: 'option', id: 'mobile', hue: 'orange', label: t('gridMobile') },
    { kind: 'option', id: 'ux', hue: 'purple', label: t('gridUX') },
    { kind: 'option', id: 'platform', hue: 'teal', label: t('gridPlatform') },
  ] as const
  const common = { filterable: true, sortable: true, groupable: true }
  const fields: ViewField[] = [
    {
      ...common,
      id: 'status',
      label: t('gridStatus'),
      icon: 'CircleCheck',
      type: { kind: 'options', multiple: false, options: statuses },
    },
    {
      ...common,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
      type: { kind: 'text' },
    },
    {
      ...common,
      id: 'owner',
      label: t('gridOwner'),
      icon: 'Inbox',
      type: {
        kind: 'people',
        multiple: false,
        people: {
          search: (query) =>
            Promise.resolve(
              people.filter((person) =>
                person.label.toLowerCase().includes(query.toLowerCase()),
              ),
            ),
          find: (id) => people.find((person) => person.id === id),
        },
      },
    },
    {
      ...common,
      id: 'due',
      label: t('gridEnd'),
      icon: 'Calendar',
      type: { kind: 'date' },
    },
    {
      ...common,
      id: 'estimate',
      label: t('gridEstimate'),
      icon: 'ChartColumn',
      type: { kind: 'number' },
    },
    {
      ...common,
      id: 'labels',
      label: t('gridTags'),
      icon: 'Bookmark',
      type: { kind: 'options', multiple: true, options: labels },
    },
  ]
  return { fields, statuses, people, labels }
}

function Results({
  rows,
  resultKey,
}: {
  rows: readonly WorkItem[]
  resultKey: string
}) {
  const t = useMessages()
  const { selection, onSelectionChange } = useRowSelection(resultKey)
  const { statuses, people, labels } = useFields()
  const [widths, setWidths] = useState(new Map<string, number>())
  function options(
    ids: readonly string[],
    choices: typeof statuses | typeof labels,
  ): CellContent {
    return ids.length === 0
      ? { kind: 'empty' }
      : {
          kind: 'options',
          options: choices.filter((choice) => ids.includes(choice.id)),
          overflowLabel: (count) => t('gridMoreLabel', { count }),
          overflowText: (count) => t('gridMore', { count }),
        }
  }
  function column(
    id: string,
    header: string,
    width: number,
    cell: GridColumn<WorkItem>['cell'],
  ): GridColumn<WorkItem> {
    return {
      id,
      header,
      width: widths.get(id) ?? width,
      minWidth: 96,
      maxWidth: 480,
      cell,
    }
  }
  const columns: GridColumn<WorkItem>[] = [
    {
      ...column('title', t('gridTitle'), 312, (row) => ({
        kind: 'text',
        text: t('gridUnique', { title: row.title, record: row.key }),
      })),
      rowHeader: true,
      pinned: 'start',
    },
    column('status', t('gridStatus'), 140, (row) =>
      options(row.status, statuses),
    ),
    column('owner', t('gridOwner'), 168, (row) => {
      const person = people.find((p) => p.id === row.owner[0])
      return person
        ? {
            kind: 'person',
            memberId: person.id,
            name: person.label,
            agent: 'agent' in person,
          }
        : { kind: 'empty' }
    }),
    column('due', t('gridEnd'), 148, (row) =>
      row.due
        ? {
            kind: 'date',
            text: t('viewDate', { date: formatCalendarDate(row.due) }),
          }
        : { kind: 'empty' },
    ),
    {
      ...column('estimate', t('gridEstimate'), 116, (row) =>
        row.estimate === undefined
          ? { kind: 'empty' }
          : { kind: 'text', text: t('viewNumber', { number: row.estimate }) },
      ),
      align: 'end',
    },
    column('labels', t('gridTags'), 240, (row) => options(row.labels, labels)),
  ]
  return (
    <Grid
      label={t('gridItemsTitle')}
      columns={columns}
      resultKey={resultKey}
      layoutRevision={0}
      selection={selection}
      onSelectionChange={onSelectionChange}
      rowCount={rows.length}
      itemCount={rows.length}
      getRow={(index) => {
        const row = rows.at(index)
        return (
          row && {
            kind: 'item',
            id: row.id,
            row,
            depth: 0,
            expanded: false,
            expandable: false,
          }
        )
      }}
      rowIds={(start, end) =>
        Promise.resolve(rows.slice(start, end).map((row) => row.id))
      }
      onColumnResize={(id, width) => {
        setWidths(new Map(widths).set(id, width))
      }}
      onRangeChange={() => undefined}
      onGroupToggle={() => undefined}
      onExpandToggle={() => undefined}
      selectRowLabel={(row) =>
        t('gridSelectRow', {
          title: t('gridUnique', { title: row.title, record: row.key }),
        })
      }
      selectAllLabel={t('gridSelectAll')}
      resizeLabel={(header) => t('gridResize', { header })}
      resizeMenu={(header) => t('gridColumnMenu', { header })}
      narrowLabel={t('gridNarrow')}
      widenLabel={t('gridWiden')}
      formatCount={useCountFormat()}
      formatRowNumber={(value) => t('metricNumber', { value })}
      emptyText={t('gridEmpty')}
      rangeLabels={useRangeLabels()}
    />
  )
}

function Example({ locale, example }: Pick<Args, 'locale' | 'example'>) {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const { fields, people, statuses, labels } = useFields()
  const [query, setQuery] = useState<ViewQuery>(() => ({
    text: '',
    filter: initialFilter(example, t('viewPlan')),
    sort: [],
    group: [],
  }))
  const [server] = useState(() => {
    const titles = [
      t('gridPlan'),
      t('gridDashboard'),
      t('gridReports'),
      t('gridAccess'),
      t('gridExport'),
      t('gridSearch'),
      t('gridFilters'),
    ]
    const rows: readonly WorkItem[] =
      example === 'grid'
        ? Array.from({ length: 600 }, (_, i): WorkItem => ({
            id: String(i + 1),
            key: t('gridRecord', { id: String(i + 1) }),
            title: titles.at(i % titles.length) ?? t('gridPlan'),
            status: statuses.slice(i % 6, (i % 6) + 1).map((s) => s.id),
            owner: people.slice(i % 5, (i % 5) + 1).map((p) => p.id),
            due:
              i % 13 === 12 ? undefined : addDays(dates.today, (i % 43) - 18),
            estimate: i % 9 === 8 ? undefined : String(((i * 7) % 32) + 1),
            labels: labels
              .filter((_, bit) => (i & (1 << bit)) !== 0)
              .map((tag) => tag.id),
          }))
        : []
    return {
      rows,
      context: {
        today: dates.today,
        weekStartsOn: dates.weekStartsOn,
        me: people[0].id,
      },
    }
  })
  const [answer, setAnswer] = useState({ query, rows: server.rows })
  useEffect(() => {
    if (example === 'grid' && answer.query !== query) {
      return requestRows(server.rows, query, server.context, (rows) => {
        setAnswer({ query, rows })
      })
    }
  }, [example, query, server, answer.query])
  const [requested, setRequested] = useState<ViewQuery>()
  useEffect(() => {
    if (!requested) return
    return requestRows(server.rows, requested, server.context, (rows) => {
      setRequested(undefined)
      setQuery(requested)
      setAnswer({ query: requested, rows })
    })
  }, [requested, server])
  const showGrid = example === 'grid'
  const toolbar = (
    <ViewToolbar
      label={t('viewToolbar')}
      fields={fields}
      query={query}
      onQueryChange={setQuery}
      labels={useLabels()}
      dates={dates}
      maxConditions={8}
      busy={showGrid && (requested !== undefined || query !== answer.query)}
      trailing={
        showGrid && (
          <Button
            size="sm"
            variant="ghost"
            icon="Table"
            onClick={() => {
              setRequested({
                ...query,
                filter: { match: 'all', items: [status('done')] },
              })
            }}
          >
            {t('viewSwitch')}
          </Button>
        )
      }
    />
  )
  if (example === 'narrow')
    return <FormFrame width="narrow">{toolbar}</FormFrame>
  if (!showGrid) return <FormFrame width="toolbar">{toolbar}</FormFrame>
  return (
    <>
      {toolbar}
      <Results rows={answer.rows} resultKey={JSON.stringify(answer.query)} />
    </>
  )
}

function ToolbarStory({ theme, density, locale, example }: Args) {
  return (
    <StoryLocale locale={locale}>
      <div className="min-w-0">
        <Scope theme={theme} density={density}>
          <Example key={example + locale} locale={locale} example={example} />
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/ViewToolbar',
  parameters: { layout: 'fullscreen' },
  component: ToolbarStory,
  args: formArgs,
} satisfies Meta<typeof ToolbarStory>
export default meta
type Story = StoryObj<typeof meta>

export const WithGrid: Story = {
  args: { example: 'grid' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const filter = canvas.getByRole('button', {
      name: zh ? /^筛选/ : /^Filter/,
    })
    await userEvent.click(filter)
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '状态' : 'Status' }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '已完成' : 'Done' }),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('listbox')).toBeNull()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(canvas.getByRole('grid')).toHaveAttribute(
        'aria-rowcount',
        '101',
      )
    })
    const chip = canvas.getByRole('button', {
      name: zh ? '状态 是 已完成' : 'Status is Done',
    })
    await userEvent.click(chip)
    await waitFor(async () => {
      await expect(
        canvas.getByRole('combobox', {
          name: zh ? /状态.*运算符/ : /Status operator/,
        }),
      ).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await userEvent.keyboard('{Delete}')
    await waitFor(async () => {
      await expect(filter).toHaveFocus()
    })
  },
}

export const Panel: Story = {
  args: { example: 'panel' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? /^筛选/ : /^Filter/ }),
    )
    await userEvent.click(
      await canvas.findByRole('button', {
        name: zh ? '全部清除' : 'Clear all',
      }),
    )
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await expect(
      canvas.getByRole('button', { name: zh ? '筛选' : 'Filter' }),
    ).toHaveFocus()
  },
}

export const Narrow: Story = {
  args: { example: 'narrow' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const search = canvas.getByRole('button', {
      name: zh ? '搜索工作项' : 'Search work items',
    })
    await userEvent.click(search)
    await expect(await canvas.findByRole('searchbox')).toHaveFocus()
    await userEvent.keyboard('WEB-4{Enter}{Escape}')
    await expect(canvas.getByRole('searchbox')).toHaveValue('')
    await userEvent.keyboard('{Escape}')
    await expect(
      canvas.getByRole('button', {
        name: zh ? '搜索工作项' : 'Search work items',
      }),
    ).toHaveFocus()
  },
}

export const Unknown: Story = {
  args: { example: 'unknown' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const first = canvas.getByRole('button', {
      name: zh ? /^未知字段/ : /^Unknown field/,
    })
    await userEvent.click(first)
    await canvas.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(first).toHaveFocus()
    })
    await userEvent.keyboard('{Backspace}')
    await expect(
      canvas.getByRole('button', {
        name: zh ? /^状态.*未知/ : /^Status.*Unknown/,
      }),
    ).toHaveFocus()
  },
}
