import type { useMessages } from '@aster/i18n/space-settings'
import type { SpaceIconOption } from '@aster/ui'
import type { SpaceIconKey } from '../data/places'
import type { SettingsRefusal } from '../data/settings'
import { spaceIcons } from '../places'

type Translate = ReturnType<typeof useMessages>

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
