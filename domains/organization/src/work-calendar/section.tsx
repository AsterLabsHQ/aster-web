import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-calendar'
import {
  BlockForm,
  Button,
  CalendarPreviewLayout,
  Checkbox,
  Description,
  EmptyState,
  FormGroup,
  Inline,
  PlaceSkeleton,
  parseCalendarDate,
  weekdayNames,
} from '@aster/ui'
import { useState } from 'react'
import { DurationField } from '../time-fields'
import type { Published, RegionYear, WorkCalendarApi } from './api'
import { useCalendar, useCalendarEditor, useRegions } from './data'
import { calendarDraft, type RuleEntry } from './form'
import { RegionPicker, useRegionName } from './holidays'
import { CalendarPreview, canPreview } from './preview'
import { describeRule, Rules } from './rules'

function SavedCalendar({ current }: { readonly current: Published }) {
  const t = useMessages()
  const locale = useLocale()
  const region = useRegionName()
  const saved = calendarDraft(current)
  const names = weekdayNames(locale, 1)
    .filter((_, index) => saved.weekdays.includes(index + 1))
    .map((day) => day.name)
  return (
    <FormGroup label={t('workCurrent')}>
      <Description>
        {t('workCurrentDays', {
          days: new Intl.ListFormat(locale, { type: 'unit' }).format(names),
        })}
      </Description>
      <Description>
        {t('workCurrentHours', {
          standard: saved.standard,
          limit: saved.limit,
        })}
      </Description>
      <Description>
        {t('workCurrentRegion', { region: region(saved.region) })}
      </Description>
      {saved.entries.length === 0 && (
        <Description>{t('workNoRules')}</Description>
      )}
      {saved.entries.map(({ id, rule }, index) => (
        <Description key={id}>
          {t('workCurrentRule', {
            position: index + 1,
            name: describeRule(t, rule),
          })}
        </Description>
      ))}
    </FormGroup>
  )
}

function calendarError(
  t: ReturnType<typeof useMessages>,
  problem: ReturnType<typeof useCalendarEditor>['problem'],
  review: boolean,
) {
  if (problem === 'invalid') return t('workInvalid')
  if (problem === 'reload') return t('workReload')
  if (problem === 'failed') return t('workSaveFailed')
  return review ? t('workConflict') : undefined
}

function Editor({
  api,
  current,
  datasets,
}: {
  readonly api: WorkCalendarApi
  readonly current: Published
  readonly datasets: readonly RegionYear[]
}) {
  const t = useMessages()
  const names = weekdayNames(useLocale(), 1)
  const [month, setMonth] = useState(currentDay)
  const {
    form,
    pending,
    problem,
    blocked,
    change,
    request,
    saved,
    save,
    reload,
  } = useCalendarEditor(api, current)
  const { base, draft, review } = form
  function toggle(day: number, checked: boolean) {
    const weekdays = checked
      ? [...draft.weekdays, day].toSorted((a, b) => a - b)
      : draft.weekdays.filter((value) => value !== day)
    change({ weekdays })
  }
  function changeRules(entries: readonly RuleEntry[], date?: string) {
    change({ entries })
    if (date !== undefined) {
      const first = parseCalendarDate(date)
      if (canPreview(first)) setMonth(first)
    }
  }
  return (
    <CalendarPreviewLayout
      preview={
        <CalendarPreview
          api={api}
          calendar={request?.body}
          datasets={datasets}
          month={month}
          onMonth={setMonth}
        />
      }
    >
      <BlockForm
        title={t('workCalendarTitle')}
        submitLabel={t(
          saved ? 'workSaved' : review ? 'workSaveChanges' : 'composerSave',
        )}
        unchanged={blocked}
        pending={pending ? t('memberSaving') : undefined}
        error={calendarError(t, problem, review)}
        onSubmit={() => {
          void save()
        }}
      >
        <Description>{t('workCalendarHint')}</Description>
        {problem === 'reload' && (
          <Button
            disabled={pending}
            onClick={() => {
              void reload()
            }}
          >
            {t('drawerRetry')}
          </Button>
        )}
        {review && <SavedCalendar current={base} />}
        <FormGroup
          label={t('workWeekdays')}
          error={
            draft.weekdays.length === 0 ? t('workWeekdaysRequired') : undefined
          }
        >
          <Inline className="gap-3">
            {names.map(({ name }, index) => (
              <Checkbox
                key={name}
                label={name}
                checked={draft.weekdays.includes(index + 1)}
                disabled={pending}
                onCheckedChange={(checked) => {
                  toggle(index + 1, checked)
                }}
              />
            ))}
          </Inline>
        </FormGroup>
        <DurationField
          label={t('workStandard')}
          value={draft.standard}
          minimum={1}
          onChange={(standard) => {
            change({ standard })
          }}
        />
        <DurationField
          label={t('workLimit')}
          value={draft.limit}
          onChange={(limit) => {
            change({ limit })
          }}
        />
        <Description>{t('workLimitHint')}</Description>
        <RegionPicker
          datasets={datasets}
          current={base.holidayRegion}
          selected={draft.region}
          pending={pending}
          onChange={(region) => {
            change({ region })
          }}
        />
        <Rules
          entries={draft.entries}
          disabled={pending}
          onChange={changeRules}
        />
      </BlockForm>
    </CalendarPreviewLayout>
  )
}

export function WorkCalendarSection({
  api,
}: {
  readonly api: WorkCalendarApi
}) {
  const t = useMessages()
  const calendar = useCalendar(api)
  const datasets = useRegions(api)
  const failure =
    calendar.state === 'failed'
      ? calendar
      : datasets.state === 'failed'
        ? datasets
        : undefined
  if (failure) {
    return (
      <EmptyState
        level={2}
        alert
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: failure.onRetry }}
      />
    )
  }
  if (calendar.state !== 'ready' || datasets.state !== 'ready')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (calendar.value?.canEdit !== true || !datasets.value)
    return <EmptyState level={2} alert icon="User" title={t('workForbidden')} />
  return <Editor api={api} current={calendar.value} datasets={datasets.value} />
}
