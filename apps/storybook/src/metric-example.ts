import { useMessages } from '@aster/i18n/stories'
import type { MetricSeries } from '@aster/ui'

type Sample = {
  title: string
  kind: string
  names: readonly string[]
  columns: readonly MetricSeries[]
  values?: boolean
  wide?: boolean
}

export function useSamples(extremes: boolean): Sample[] {
  const t = useMessages()
  const sprints = (length: number) =>
    Array.from({ length }, (_, i) => t('gridSprint', { number: i + 1 }))
  const count = (values: MetricSeries['values']): MetricSeries => ({
    id: 'count',
    name: t('mcCount'),
    values,
  })
  const exact = (value: string) => t('metricExampleExact', { value })
  const states = [
    t('gridPlanned'),
    t('gridInProgress'),
    t('gridReview'),
    t('gridDone'),
  ]
  const columns = [
    { id: 'planned', name: t('gridPlanned'), values: [6, 2, null, 7] },
    { id: 'done', name: t('gridDone'), values: [-3, 3, 4, 1] },
  ]
  if (extremes)
    return [
      {
        title: t('metricExampleOne'),
        kind: 'line',
        names: sprints(1),
        columns: [count([28])],
        values: true,
      },
      { title: t('metricExampleEmpty'), kind: 'area', names: [], columns: [] },
      {
        title: t('metricExampleMany'),
        kind: 'area',
        names: sprints(40),
        columns: [
          count(
            Array.from({ length: 40 }, (_, i) =>
              i % 11 === 6 ? null : ((i * 3) % 7) - 2,
            ),
          ),
        ],
        wide: true,
      },
      {
        title: t('metricExampleOwners'),
        kind: 'horizontal_bar',
        names: [t('gridPersonA'), t('boardName'), t('gridPersonB')],
        columns: [
          { id: 'hours', name: t('boardName'), values: [-3.25, 12, 5] },
        ],
        values: true,
      },
      {
        title: t('metricExampleGroups'),
        kind: 'bar',
        names: states,
        columns: sprints(10).map((name, i) => ({
          id: String(i),
          name,
          values: [i + 1, 10 - i, i % 4, i > 7 ? null : 2],
        })),
      },
      {
        title: t('metricExampleUnknown'),
        kind: 'funnel',
        names: states,
        columns,
      },
      {
        title: t('metricExampleAccurate'),
        kind: 'bar',
        names: sprints(1),
        columns: [
          {
            ...count([null]),
            exact: [exact('98765432109876543210.123456789')],
          },
        ],
      },
    ]
  return [
    {
      title: t('mcBar'),
      kind: 'bar',
      names: sprints(4),
      columns: [
        {
          ...count([14, 6.75, 0, 11]),
          exact: ['14', '6.7500', '0', '11'].map(exact),
        },
      ],
      values: true,
    },
    {
      title: t('mcHorizontal'),
      kind: 'horizontal_bar',
      names: sprints(4),
      columns,
      values: true,
    },
    { title: t('mcLine'), kind: 'line', names: sprints(4), columns },
    { title: t('mcArea'), kind: 'area', names: sprints(4), columns },
    {
      title: t('mcDonut'),
      kind: 'donut',
      names: sprints(8),
      columns: [count([9, 6, 5, 4, 3, 2, 1, 2])],
      values: true,
    },
    {
      title: t('mcIndicator'),
      kind: 'indicator',
      names: [t('mcTotal')],
      columns: [count([164])],
    },
    {
      title: t('mcTable'),
      kind: 'table',
      names: sprints(4),
      columns,
      wide: true,
    },
  ]
}
