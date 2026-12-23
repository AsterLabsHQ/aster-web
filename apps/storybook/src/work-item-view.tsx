import { Grid, type GridColumn, type CellContent } from '@aster/grid'
import { useMessages } from '@aster/i18n/stories'
import { useViewLabels } from '@aster/work-items'
import { Button, addDays, formatCalendarDate, ViewFrame } from '@aster/ui'
import { FormFrame } from '@aster/ui/foundations'
import {
  ViewToolbar,
  type ViewQuery,
  type ViewFilter,
  type ViewSort,
} from '@aster/view-query'
import { useEffect, useState } from 'react'
import { useDateConfig } from './date-examples'
import type { FormArgs } from './form-examples'
import { useRowSelection } from './grid-selection'
import { useFields } from './view-examples'
import { useCountFormat, useRangeLabels } from './story-locale'
import {
  requestRows,
  orderRows,
  type Result,
  type WorkItem,
} from './view-query-server'

type Args = FormArgs & {
  example: 'grid' | 'panel' | 'narrow' | 'unknown' | 'empty' | 'saved'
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
    case 'empty':
      return { match: 'all', items: [] }
    case 'saved':
      return { match: 'all', items: [status('done')] }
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

function Results({
  wide,
  result,
  resultKey,
  sort,
  onSort,
}: {
  wide: boolean
  result: Result
  resultKey: string
  sort: ViewSort | undefined
  onSort: (id: string) => void
}) {
  const t = useMessages()
  const { selection, onSelectionChange } = useRowSelection(resultKey)
  const { statuses, people, labels } = useFields()
  const [widths, setWidths] = useState(new Map<string, number>())
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [previous, setPrevious] = useState(resultKey)
  if (previous !== resultKey) {
    setPrevious(resultKey)
    setCollapsed(new Set())
  }
  function toggle(id: string) {
    const next = new Set(collapsed)
    if (!next.delete(id)) next.add(id)
    setCollapsed(next)
  }
  function visible() {
    if (!collapsed.size) return result.rows
    const output: Result['rows'][number][] = []
    let hidden: number | undefined
    for (const row of result.rows) {
      if (row.kind === 'item') {
        if (hidden === undefined) output.push(row)
        continue
      }
      const depth = row.depth ?? 0
      if (hidden !== undefined && depth > hidden) continue
      hidden = collapsed.has(row.id) ? depth : undefined
      output.push({ ...row, collapsed: hidden !== undefined })
    }
    return output
  }
  const rows = visible()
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
      ...(sort?.fieldId === id ? { sort: sort.direction } : {}),
      onSort: () => {
        onSort(id)
      },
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
  if (wide) {
    for (const [id, header, value] of [
      ['team', 'gridTeam', 'gridWeb'],
      ['project', 'gridProject', 'shellProduct'],
      ['reviewer', 'gridReviewer', 'gridPersonA'],
      ['reporter', 'gridReporter', 'gridPersonB'],
      ['milestone', 'gridMilestone', 'gridBeta'],
      ['creator', 'gridCreator', 'gridPersonD'],
      ['approver', 'gridApprover', 'gridPersonE'],
      ['stream', 'gridWorkstream', 'gridUX'],
      ['release', 'gridRelease', 'gridSpring'],
    ] as const) {
      columns.push({
        id,
        header: t(header),
        width: widths.get(id) ?? (id === 'release' ? 316 : 320),
        minWidth: 96,
        maxWidth: 480,
        cell: () => ({ kind: 'text', text: t(value) }),
      })
    }
  }
  return (
    <Grid
      fill
      label={t('gridItemsTitle')}
      columns={columns}
      resultKey={resultKey}
      layoutRevision={JSON.stringify(Array.from(collapsed))}
      selection={selection}
      onSelectionChange={onSelectionChange}
      rowCount={rows.length}
      itemCount={result.itemCount}
      getRow={(index) => rows.at(index)}
      rowIds={(start, end) =>
        Promise.resolve(
          rows
            .slice(start, end)
            .flatMap((row) => (row.kind === 'item' ? [row.id] : [])),
        )
      }
      onColumnResize={(id, width) => {
        setWidths(new Map(widths).set(id, width))
      }}
      onRangeChange={() => undefined}
      onGroupToggle={toggle}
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
      rowNumbers
      formatRowNumber={(value) => t('metricNumber', { value })}
      emptyText={t(rows.length === 0 ? 'gridEmpty' : 'gridBlank')}
      rangeLabels={useRangeLabels()}
    />
  )
}

export function WorkItemView({
  locale,
  example,
  fill = false,
  wide = false,
  byStatus = false,
}: Pick<Args, 'locale' | 'example'> & {
  fill?: boolean
  wide?: boolean
  byStatus?: boolean
}) {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const { fields, people, statuses, labels } = useFields()
  const savedField =
    example === 'unknown'
      ? 'retired'
      : example === 'saved'
        ? 'status'
        : undefined
  const [query, setQuery] = useState<ViewQuery>(() => ({
    text: '',
    filter: initialFilter(example, t('viewPlan')),
    sort: savedField ? [{ fieldId: savedField, direction: 'ascending' }] : [],
    group: savedField ? [savedField] : byStatus ? ['status'] : [],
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
        statuses,
        labels,
        people,
        locale,
        blank: t('gridBlank'),
        countLabel: (count: number) => t('gridItems', { count }),
        joinLabels: (first: string, second: string) =>
          t('viewValues', { first, second }),
      },
    }
  })
  const [answer, setAnswer] = useState(() => ({
    query,
    result: orderRows(server.rows, query, server.context),
  }))
  useEffect(() => {
    if (example === 'grid' && answer.query !== query) {
      return requestRows(server.rows, query, server.context, (result) => {
        setAnswer({ query, result })
      })
    }
  }, [example, query, server, answer.query])
  const [requested, setRequested] = useState<ViewQuery>()
  useEffect(() => {
    if (!requested) return
    return requestRows(server.rows, requested, server.context, (result) => {
      setRequested(undefined)
      setQuery(requested)
      setAnswer({ query: requested, result })
    })
  }, [requested, server])
  const showGrid = example === 'grid'
  const primary = query.sort[0]
  function sortBy(fieldId: string) {
    const direction =
      primary?.fieldId === fieldId && primary.direction === 'ascending'
        ? 'descending'
        : 'ascending'
    setQuery({ ...query, sort: [{ fieldId, direction }] })
  }
  const toolbar = (
    <ViewToolbar
      label={t('viewToolbar')}
      fields={fields}
      query={query}
      onQueryChange={setQuery}
      labels={useViewLabels()}
      dates={dates}
      maxConditions={8}
      busy={showGrid && (requested !== undefined || query !== answer.query)}
      trailing={
        !fill &&
        (showGrid || example === 'saved') && (
          <Button
            size="sm"
            variant="ghost"
            icon="Table"
            onClick={() => {
              const clear =
                query.filter.items.length > 0 ||
                query.sort.length > 0 ||
                query.group.length > 0
              setRequested({
                ...query,
                filter: { match: 'all', items: clear ? [] : [status('done')] },
                sort: [],
                group: [],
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
    <ViewFrame fill={fill} toolbar={toolbar}>
      <Results
        wide={wide}
        result={answer.result}
        resultKey={JSON.stringify(answer.query)}
        sort={primary}
        onSort={sortBy}
      />
    </ViewFrame>
  )
}
