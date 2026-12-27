import { useMessages } from '@aster/i18n/metrics'

export type MetricLabels = ReturnType<typeof useMetricLabels>

export function useMetricLabels() {
  const t = useMessages()
  return {
    unknown: t('mcUnknown'),
    none: t('mcNone'),
    total: t('mcTotal'),
    yes: t('itemsYes'),
    no: t('itemsNo'),
    project: t('project'),
    status: t('mcStatus'),
    type: t('mcType'),
    assignee: t('mcAssignee'),
    weekOf: (day: string) => t('mcWeekOf', { day }),
    quarterOf: (year: string, quarter: number) =>
      t('mcQuarterOf', { year, quarter }),
    of: (measure: string, field: string) => t('mcOf', { measure, field }),
    operations: {
      count: t('mcCount'),
      sum: t('mcSum'),
      avg: t('mcAvg'),
      min: t('mcMin'),
      max: t('mcMax'),
      formula: t('mcFormula'),
    },
    kinds: {
      bar: t('mcBar'),
      horizontal_bar: t('mcHorizontal'),
      line: t('mcLine'),
      area: t('mcArea'),
      donut: t('mcDonut'),
      indicator: t('mcIndicator'),
      table: t('mcTable'),
      pivot: t('mcPivot'),
      funnel: t('mcFunnel'),
    },
    properties: {
      created_at: t('mcDateCreated'),
      updated_at: t('mcDateUpdated'),
      start_date: t('mcStart'),
      due_date: t('mcDue'),
    },
    periods: {
      day: t('mcDay'),
      week: t('mcWeek'),
      month: t('mcMonth'),
      quarter: t('mcQuarter'),
    },
  }
}
