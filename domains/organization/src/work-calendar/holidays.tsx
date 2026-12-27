import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-calendar'
import {
  ActionList,
  Description,
  EmptyState,
  ErrorMessage,
  SearchSelect,
  Spinner,
  type Choice,
  type SearchSelectProps,
} from '@aster/ui'
import type { RegionYear, WorkCalendarApi } from './api'
import { useHolidays } from './data'

export function usePickerLabels(): SearchSelectProps['labels'] {
  const t = useMessages()
  return {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('searchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  }
}

export function useRegionName() {
  const t = useMessages()
  const countries = new Intl.DisplayNames(useLocale(), { type: 'region' })
  return (region: string) => {
    if (!region) return t('workRegionNone')
    const name = countries.of(region.slice(0, 2))
    return name !== undefined && region.length > 2
      ? t('workRegionArea', { name, region })
      : (name ?? region)
  }
}

// One option per region across all years, retaining the saved and draft choices.
function regionChoices(
  datasets: readonly RegionYear[],
  current: string | undefined,
  selected: string,
  label: (region: string) => string,
  locale: string,
) {
  const regions = new Map<string, Choice>()
  function include(region: string) {
    if (region && !regions.has(region))
      regions.set(region, { kind: 'option', id: region, label: label(region) })
  }
  for (const item of datasets) include(item.region)
  if (current !== undefined) include(current)
  include(selected)
  const items = Array.from(regions.values()).sort((a, b) =>
    a.label.localeCompare(b.label, locale),
  )
  return { items, value: regions.get(selected) ?? null }
}

export function RegionPicker({
  datasets,
  current,
  selected,
  pending,
  onChange,
}: {
  readonly datasets: readonly RegionYear[]
  readonly current: string | undefined
  readonly selected: string
  readonly pending: boolean
  readonly onChange: (region: string) => void
}) {
  const t = useMessages()
  const { items, value } = regionChoices(
    datasets,
    current,
    selected,
    useRegionName(),
    useLocale(),
  )
  return (
    <SearchSelect
      label={t('workRegion')}
      labels={usePickerLabels()}
      allowClear
      disabled={pending}
      items={items}
      value={value}
      placeholder={t('workRegionNone')}
      onValueChange={(choice) => {
        onChange(choice?.id ?? '')
      }}
    />
  )
}

// The regional calendar can include compensating workdays and dates a rule overrides.
export function ImportedDays({
  api,
  source,
  first,
  last,
}: {
  readonly api: WorkCalendarApi
  readonly source: RegionYear
  readonly first: string
  readonly last: string
}) {
  const t = useMessages()
  const answer = useHolidays(api, source)
  if (answer.state === 'loading') return <Spinner label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        alert
        icon="CircleAlert"
        title={t('workHolidayFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  if (answer.value === null)
    return <ErrorMessage>{t('workForbidden')}</ErrorMessage>
  if (answer.value === 'gone')
    return (
      <Description>
        {t('workMissingYear', { year: String(source.year) })}
      </Description>
    )
  const days = answer.value.days.filter(
    (day) => day.date >= first && day.date <= last,
  )
  if (!days.length) return null
  const title = t('workImported')
  return (
    <ActionList
      label={title}
      title={title}
      level={3}
      rows={days.map((day) => ({
        id: day.date,
        name: day.name,
        meta: day.date,
        detail: t(day.working ? 'workRuleWorking' : 'workRuleOff'),
      }))}
    />
  )
}
