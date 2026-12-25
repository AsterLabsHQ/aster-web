import type { useMessages } from '@aster/i18n/spaces'
import type { Choice, SpaceIconOption } from '@aster/ui'
import type { SpaceIconKey } from '../data/places'
import type { SettingsRefusal } from '../data/settings'
import { spaceIcons } from '../places'

type Translate = ReturnType<typeof useMessages>

// Such as "Asia/Shanghai (GMT+08:00)".
function toZone(id: string): Choice {
  return { kind: 'option', id, label: id + offset(id) }
}
function offset(timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts()
    const name = parts.find(({ type }) => type === 'timeZoneName')
    return name ? ` (${name.value})` : ''
  } catch {
    // The server can know a zone that this browser does not.
    return ''
  }
}
const zones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])].map(
  toZone,
)
export function timeZone(id: string) {
  return zones.find((zone) => zone.id === id) ?? toZone(id)
}
// The one that is chosen can be missing in the list of this browser.
export function timeZones(current: string) {
  const known = zones.some(({ id }) => id === current)
  return known ? zones : [timeZone(current), ...zones]
}

const iconLabelKey: Record<
  SpaceIconKey,
  | 'settingsIconDefault'
  | 'settingsIconBuilding'
  | 'settingsIconCode'
  | 'settingsIconFilm'
  | 'settingsIconLayers'
  | 'settingsIconRocket'
  | 'settingsIconShapes'
> = {
  '': 'settingsIconDefault',
  building: 'settingsIconBuilding',
  code: 'settingsIconCode',
  film: 'settingsIconFilm',
  layers: 'settingsIconLayers',
  rocket: 'settingsIconRocket',
  shapes: 'settingsIconShapes',
}

export function iconOptions(
  t: Translate,
): readonly SpaceIconOption<SpaceIconKey>[] {
  return spaceIcons.map(({ key, icon }) => ({
    value: key,
    icon,
    label: t(iconLabelKey[key]),
  }))
}

export function refusalText(t: Translate, refusal: SettingsRefusal) {
  switch (refusal) {
    case 'stale':
      return t('settingsStale')
    case 'forbidden':
      return t('settingsForbidden')
    case 'gone':
      return t('memberGone')
    case 'invalid':
      return t('recordInvalid')
    case 'failed':
      return t('recordFailed')
  }
}
