import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/inbox-preferences'
import {
  Description,
  RadioGroup,
  SearchSelect,
  timeZone,
  timeZones,
  type Choice,
  type SearchSelectProps,
} from '@aster/ui'
import type { PreferenceChange, Preferences } from '../data/preferences'
import { delivery, groups, mergeSelection } from './topics'

function useLabels(): SearchSelectProps['labels'] {
  const t = useMessages()
  return {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  }
}

function option(id: string, label: string): Choice {
  return { kind: 'option', id, label }
}

export function ProjectFilter({
  projects,
  muted,
  busy,
  onChange,
}: {
  readonly projects: readonly { readonly id: string; readonly name: string }[]
  readonly muted: readonly string[]
  readonly busy: boolean
  readonly onChange: (update: PreferenceChange) => void
}) {
  const t = useMessages()
  const labels = useLabels()
  const items = projects.map(({ id, name }) => option(id, name))
  return (
    <SearchSelect
      multiple
      allowClear
      label={t('preferenceProjects')}
      labelHidden
      placeholder={t('preferenceChooseProjects')}
      labels={labels}
      items={items}
      value={items.filter(({ id }) => muted.includes(id))}
      disabled={busy}
      onValueChange={(chosen) => {
        onChange({ mutedProjectIds: mergeSelection(muted, items, chosen) })
      }}
    />
  )
}

function hoursOfDay(locale: string) {
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return Array.from({ length: 24 }, (_, hour) =>
    option(String(hour), formatter.format(Date.UTC(2000, 0, 1, hour))),
  )
}

export function EmailFilter({
  email,
  busy,
  onChange,
}: {
  readonly email: Preferences['email']
  readonly busy: boolean
  readonly onChange: (update: PreferenceChange) => void
}) {
  const t = useMessages()
  const labels = useLabels()
  const hours = hoursOfDay(useLocale())
  const items = groups.flatMap(({ topics }) =>
    topics.map(([id, label]) => option(id, t(label))),
  )
  const chosen = items.filter(({ id }) => email.kinds.includes(id))
  return (
    <div className="grid gap-4">
      <RadioGroup
        label={t('preferenceFrequency')}
        value={email.mode}
        disabled={busy}
        options={delivery.map(([value, label, detail]) => ({
          value,
          label: t(label),
          description: t(detail),
        }))}
        onValueChange={(mode) => {
          onChange({ email: { mode } })
        }}
      />
      {email.mode === 'daily' && (
        <>
          <SearchSelect
            label={t('preferenceHour')}
            placeholder={t('preferenceHour')}
            labels={labels}
            items={hours}
            value={hours.at(email.dailyHour) ?? null}
            disabled={busy}
            onValueChange={(value) => {
              if (value) onChange({ email: { dailyHour: Number(value.id) } })
            }}
          />
          <SearchSelect
            label={t('settingsTimeZone')}
            placeholder={t('settingsTimeZoneChoose')}
            labels={{ ...labels, search: t('settingsTimeZoneSearch') }}
            items={timeZones(email.timeZone)}
            value={timeZone(email.timeZone)}
            disabled={busy}
            onValueChange={(value) => {
              if (value) onChange({ email: { timeZone: value.id } })
            }}
          />
        </>
      )}
      {email.mode !== 'off' && (
        <>
          <SearchSelect
            multiple
            allowClear
            label={t('preferenceEmailKinds')}
            placeholder={t(
              email.kinds.length === 0
                ? 'preferenceAllKinds'
                : 'preferenceOtherKinds',
            )}
            labels={labels}
            items={items}
            value={chosen}
            disabled={busy}
            onValueChange={(next) => {
              onChange({
                email: { kinds: mergeSelection(email.kinds, items, next) },
              })
            }}
          />
          <Description>{t('preferenceEmailDetail')}</Description>
        </>
      )}
    </div>
  )
}
