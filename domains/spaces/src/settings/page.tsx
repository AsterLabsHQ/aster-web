import { useMessages } from '@aster/i18n'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import {
  Block,
  Button,
  EmptyState,
  ErrorMessage,
  Inline,
  Input,
  PageBody,
  SearchSelect,
  SpaceIconPicker,
  Stack,
  Switch,
  useToast,
} from '@aster/ui'
import { useMemo, useState, type ReactNode } from 'react'
import type { Space } from '../data/places'
import {
  settingsReading,
  type SettingsApi,
  type SpaceSettings,
} from '../data/settings'
import { SpaceGate } from '../pages'
import { PlacePage, ready } from '../place-page'
import type { Places } from '../places'
import {
  iconOptions,
  refusalText,
  timeZoneChoice,
  timeZoneChoices,
} from './options'

const maxNameLength = 120

type SettingsValues = Pick<
  SpaceSettings,
  'name' | 'iconKey' | 'baseTimeZone' | 'showLateNodes'
>

type DraftEdits = {
  readonly name?: string | undefined
  readonly iconKey?: SpaceSettings['iconKey'] | undefined
  readonly baseTimeZone?: string | undefined
  readonly showLateNodes?: boolean | undefined
}

function SettingsForm({
  api,
  settings,
  kept,
}: {
  readonly api: SettingsApi
  readonly settings: SpaceSettings
  readonly kept: ReturnType<typeof useKept<SpaceSettings>>
}) {
  const t = useMessages()
  const refresh = useRefresh()
  const { show } = useToast()
  // Track only locally edited fields so a 409 refresh keeps them and updates the rest.
  const [edits, setEdits] = useState<DraftEdits>({})
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string>()

  const draft: SettingsValues = {
    name: edits.name ?? settings.name,
    iconKey: edits.iconKey ?? settings.iconKey,
    baseTimeZone: edits.baseTimeZone ?? settings.baseTimeZone,
    showLateNodes: edits.showLateNodes ?? settings.showLateNodes,
  }
  const dirty =
    draft.name.trim() !== settings.name ||
    draft.iconKey !== settings.iconKey ||
    draft.baseTimeZone !== settings.baseTimeZone ||
    draft.showLateNodes !== settings.showLateNodes

  const zones = useMemo(
    () => timeZoneChoices(draft.baseTimeZone),
    [draft.baseTimeZone],
  )
  const selectedZone = useMemo(
    () =>
      zones.find((item) => item.id === draft.baseTimeZone) ??
      timeZoneChoice(draft.baseTimeZone),
    [zones, draft.baseTimeZone],
  )

  function change(patch: DraftEdits) {
    setEdits((current) => ({
      name:
        patch.name !== undefined
          ? patch.name === settings.name
            ? undefined
            : patch.name
          : current.name,
      iconKey:
        patch.iconKey !== undefined
          ? patch.iconKey === settings.iconKey
            ? undefined
            : patch.iconKey
          : current.iconKey,
      baseTimeZone:
        patch.baseTimeZone !== undefined
          ? patch.baseTimeZone === settings.baseTimeZone
            ? undefined
            : patch.baseTimeZone
          : current.baseTimeZone,
      showLateNodes:
        patch.showLateNodes !== undefined
          ? patch.showLateNodes === settings.showLateNodes
            ? undefined
            : patch.showLateNodes
          : current.showLateNodes,
    }))
  }

  function validateName(value: string) {
    const trimmed = value.trim()
    if (trimmed === '') return t('spaceNewNameRequired')
    if (trimmed.length > maxNameLength)
      return t('textMost', { most: maxNameLength })
    return undefined
  }

  async function save() {
    setTried(true)
    if (validateName(draft.name) !== undefined) {
      setFocus({})
      return
    }
    setSaving(true)
    setNotice(undefined)
    const result = await api.save(settings.spaceId, {
      name: draft.name.trim(),
      iconKey: draft.iconKey,
      baseTimeZone: draft.baseTimeZone,
      showLateNodes: draft.showLateNodes,
      expectedRevision: settings.revision,
    })
    if (typeof result === 'string') {
      if (result === 'stale') await kept.refresh()
      setNotice(refusalText(t, result))
      setSaving(false)
      return
    }
    kept.change(() => result)
    setEdits({})
    setTried(false)
    await refresh()
    setSaving(false)
    show({ tone: 'success', title: t('settingsSaved') })
  }

  return (
    <PageBody narrow>
      <Block title={t('settingsGeneral')}>
        <Stack className="gap-4">
          {notice !== undefined && <ErrorMessage>{notice}</ErrorMessage>}
          <Input
            label={t('spaceNewName')}
            value={draft.name}
            disabled={saving}
            onChange={(value) => {
              change({ name: value })
            }}
            error={tried ? validateName(draft.name) : undefined}
            focusRequest={focus}
          />
          <SpaceIconPicker
            label={t('settingsIcon')}
            value={draft.iconKey}
            disabled={saving}
            onValueChange={(value) => {
              change({ iconKey: value })
            }}
            options={iconOptions(t)}
          />
          <SearchSelect
            label={t('settingsTimeZone')}
            placeholder={t('settingsTimeZoneChoose')}
            disabled={saving}
            items={zones}
            value={selectedZone}
            onValueChange={(next) => {
              if (next) change({ baseTimeZone: next.id })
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
            onCheckedChange={(checked) => {
              change({ showLateNodes: checked })
            }}
          />
          <Inline className="gap-2">
            <Button
              variant="primary"
              disabled={!dirty}
              pending={saving ? t('memberSaving') : undefined}
              onClick={() => {
                void save()
              }}
            >
              {t('composerSave')}
            </Button>
          </Inline>
        </Stack>
      </Block>
    </PageBody>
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
  const reading = settingsReading(api, space.id)
  const kept = useKept(reading)
  const answer = useAnswer({
    ...reading,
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
      {(settings) => <SettingsForm api={api} settings={settings} kept={kept} />}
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
