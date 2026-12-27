import { useMessages } from '@aster/i18n/space-settings'
import { useAnswer, useKept, useOnScreen, useRefresh } from '@aster/platform'
import {
  Block,
  Button,
  EmptyState,
  PageForm,
  SearchSelect,
  SpaceIconPicker,
  Switch,
  timeZone,
  timeZones,
  useToast,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Space } from '../data/places'
import type { RecycleBinApi } from '../data/recycle-bin'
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
import { iconOptions, refusalText } from './options'
import { RequestPolicy } from './request-policy'
import { RecycleSpace } from '../recycle-bin/space-dialog'

type Values = Omit<SpaceSettings, 'spaceId' | 'revision'>

// What saving would change.
function differences(draft: Values, base: Values): Partial<Values> {
  return {
    ...(draft.name !== base.name && { name: draft.name }),
    ...(draft.iconKey !== base.iconKey && { iconKey: draft.iconKey }),
    ...(draft.baseTimeZone !== base.baseTimeZone && {
      baseTimeZone: draft.baseTimeZone,
    }),
    ...(draft.showLateNodes !== base.showLateNodes && {
      showLateNodes: draft.showLateNodes,
    }),
  }
}

function SettingsForm({
  api,
  settings,
  after,
}: {
  readonly api: SettingsApi
  readonly settings: SpaceSettings
  readonly after: ReactNode
}) {
  const t = useMessages()
  const kept = useKept(settingsReading(api, settings.spaceId))
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const { show } = useToast()
  // What this person looked at when the changes began. A later answer must not take
  // its place in silence, or saving would undo what somebody else did.
  const [base, setBase] = useState(settings)
  const [edits, setEdits] = useState<Partial<Values>>({})
  const [saving, setSaving] = useState(false)
  const [refusal, setRefusal] = useState<SettingsRefusal>()
  const draft: Values = { ...base, ...edits }
  const name = useName(draft.name)
  const changes = differences({ ...draft, name: name.name }, base)
  const unchanged = Object.keys(changes).length === 0
  if (unchanged && base !== settings) setBase(settings)
  function change(patch: Partial<Values>) {
    setEdits({ ...edits, ...patch })
  }
  async function send(): Promise<SettingsRefusal | undefined> {
    const result = await api.save(base.spaceId, {
      name: name.name,
      iconKey: draft.iconKey,
      baseTimeZone: draft.baseTimeZone,
      showLateNodes: draft.showLateNodes,
      expectedRevision: base.revision,
    })
    if (result === 'stale') {
      const latest = await kept.read()
      if (!latest) return 'failed'
      setBase(latest)
      setEdits(changes)
      return result
    }
    if (typeof result === 'string') return result
    kept.change(() => result)
    setBase(result)
    setEdits({})
    return undefined
  }
  async function save() {
    setSaving(true)
    setRefusal(undefined)
    const refused = await send()
    const place = { name: name.name }
    if (refused === undefined)
      show({ tone: 'success', title: t('settingsSaved', place) })
    else if (isOnScreen()) setRefusal(refused)
    else
      show({
        tone: 'destructive',
        title: t('settingsNotSaved', place),
        detail: refusalText(t, refused),
      })
    // The name and the icon stand in many places, and a refusal says that this page
    // is out of date.
    await refresh()
    setSaving(false)
  }
  return (
    <PageForm
      title={t('settingsGeneral')}
      error={refusal && refusalText(t, refusal)}
      submitLabel={t('composerSave')}
      unchanged={unchanged}
      pending={saving ? t('memberSaving') : undefined}
      after={after}
      onSubmit={() => {
        if (name.check()) void save()
      }}
    >
      <NameField
        name={name}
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
  recycle,
  space,
  mark,
}: {
  readonly places: Places
  readonly api: SettingsApi
  readonly recycle: RecycleBinApi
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
      {(settings) => (
        <SettingsForm
          api={api}
          settings={settings}
          after={
            <>
              <RequestPolicy api={api} spaceId={space.id} />
              <Block
                title={t('spaceAudit')}
                description={t('spaceAuditSettingsHint')}
              >
                <div className="flex">
                  <Button
                    variant="secondary"
                    onClick={places.links.audit(space.id).onFollow}
                  >
                    {t('spaceAuditOpen')}
                  </Button>
                </div>
              </Block>
              <RecycleSpace
                places={places}
                api={recycle}
                spaceId={space.id}
                spaceName={settings.name}
              />
            </>
          }
        />
      )}
    </PlacePage>
  )
}

export function SpaceSettingsPage({
  places,
  api,
  recycle,
  spaceId,
}: {
  readonly places: Places
  readonly api: SettingsApi
  readonly recycle: RecycleBinApi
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
            recycle={recycle}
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
