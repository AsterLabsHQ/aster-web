import type { useMessages } from '@aster/i18n/project-settings'
import type { VersionDetail } from '../api'

type Upgrade = NonNullable<VersionDetail['upgrade']>

export function upgradeText(
  t: ReturnType<typeof useMessages>,
  { state, moved }: Upgrade,
) {
  switch (state) {
    case 'pending':
      return t('versionMoving', { count: moved })
    case 'finished':
      return t('versionMoved', { count: moved })
    case 'superseded':
      return t('versionMovedOn', { count: moved })
    case 'blocked':
      return t('versionMoveStopped', { count: moved })
  }
  return [state, t('versionMoved', { count: moved })].join(' · ')
}
