import { useMessages } from '@aster/i18n'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import {
  EmptyState,
  PageForm,
  SearchSelect,
  SpaceIconPicker,
  Switch,
  useToast,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Space } from '../data/places'
import {
  settingsReading,
  type SettingsApi,
  type SettingsRefusal,
  type SpaceSettings,
} from '../data/settings'
import { NameField, useName } from '../name-field'
import { SpaceGate } from '../pages'
import { PlacePage, ready } from '../place-page'
import type { Places } from '../places'
import { iconOptions, refusalText, timeZone, timeZones } from './options'

type Values = Omit<SpaceSettings, 'spaceId' | 'revision'>

function SettingsForm({
  api,
  settings,
}: {
  readonly api: SettingsApi
  readonly settings: SpaceSettings
}) {
  const t = useMessages()
  const kept = useKept(settingsReading(api, settings.spaceId))
  const refresh = useRefresh()
  const { show } = useToast()
  // Only what differs from the server, so that the rest follows what others save.
  const [edits, setEdits] = useState<Partial<Values>>({})
  const [saving, setSaving] = useState(false)
  const [refusal, setRefusal] = useState<SettingsRefusal>()
  const draft: Values = { ...settings, ...edits }
  const name = useName(draft.name)
  function change(patch: Partial<Values>) {
    const next = { ...draft, ...patch }
    setEdits({
      ...(next.name !== settings.name && { name: next.name }),
      ...(next.iconKey !== settings.iconKey && { iconKey: next.iconKey }),
      ...(next.baseTimeZone !== settings.baseTimeZone && {
        baseTimeZone: next.baseTimeZone,
      }),
      ...(next.showLateNodes !== settings.showLateNodes && {
        showLateNodes: next.showLateNodes,
      }),
    })
  }
  async function save() {
    setSaving(true)
    setRefusal(undefined)
    const result = await api.save(settings.spaceId, {
      name: name.name,
      iconKey: draft.iconKey,
      baseTimeZone: draft.baseTimeZone,
      showLateNodes: draft.showLateNodes,
      expectedRevision: settings.revision,
    })
    if (typeof result === 'string') {
      setRefusal(result)
    } else {
      kept.change(() => result)
      setEdits({})
      show({ tone: 'success', title: t('settingsSaved') })
    }
    // The name and the icon stand in many places. Also after a refusal, the page
    // is not up to date.
    await refresh()
    setSaving(false)
  }
  return (
    <PageForm
      title={t('settingsGeneral')}
      error={refusal && refusalText(t, refusal)}
      submitLabel={t('composerSave')}
      unchanged={Object.keys(edits).length === 0}
      pending={saving ? t('memberSaving') : undefined}
      onSubmit={() => {
        if (name.check()) void save()
      }}
    >
      <NameField
        name={name}
        disabled={saving}
        onChange={(text) => {
          change({ name: text })
        }}
      />
      <SpaceIconPicker
        label={t('settingsIcon')}
        value={draft.iconKey}
        disabled={saving}
        onValueChange={(iconKey) => {
          change({ iconKey })
        }}
        options={iconOptions(t)}
      />
      <SearchSelect
        label={t('settingsTimeZone')}
        placeholder={t('settingsTimeZoneChoose')}
        disabled={saving}
        items={timeZones(draft.baseTimeZone)}
        value={timeZone(draft.baseTimeZone)}
        onValueChange={(zone) => {
          if (zone) change({ baseTimeZone: zone.id })
        }}
        labels={{
          search: t('settingsTimeZoneSearch'),
          empty: t('gridNoMatches'),
          searching: t('gridSearching'),
          failed: t('gridSearchFailed'),
          clear: t('gridClearSelection'),
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('gridMoreLabel', { count }),
        }}
      />
      <Switch
        label={t('settingsShowLateNodes')}
        description={t('settingsShowLateNodesDetail')}
        checked={draft.showLateNodes}
        disabled={saving}
        onCheckedChange={(showLateNodes) => {
          change({ showLateNodes })
        }}
      />
    </PageForm>
  )
}

function SettingsContent({
  places,
  api,
  space,
  mark,
}: {
  readonly places: Places
  readonly api: SettingsApi
  readonly space: Space
  readonly mark: ReactNode
}) {
  const t = useMessages()
  const answer = useAnswer({
    ...settingsReading(api, space.id),
    select: (settings) => settings,
  })
  return (
    <PlacePage
      places={places}
      title={t('settingsOf', { name: space.name })}
      kind={t('settings')}
      mark={mark}
      answer={answer}
    >
      {(settings) => <SettingsForm api={api} settings={settings} />}
    </PlacePage>
  )
}

export function SpaceSettingsPage({
  places,
  api,
  spaceId,
}: {
  readonly places: Places
  readonly api: SettingsApi
  readonly spaceId: string
}) {
  const t = useMessages()
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) =>
        space.role === 'admin' ? (
          <SettingsContent
            key={space.id}
            places={places}
            api={api}
            space={space}
            mark={mark}
          />
        ) : (
          <PlacePage
            places={places}
            title={t('settingsOf', { name: space.name })}
            kind={t('settings')}
            mark={mark}
            answer={ready(undefined)}
          >
            {() => (
              <EmptyState
                level={2}
                icon="Settings"
                title={t('settingsAdminOnly')}
                description={t('settingsAdminOnlyDetail')}
              />
            )}
          </PlacePage>
        )
      }
    </SpaceGate>
  )
}
