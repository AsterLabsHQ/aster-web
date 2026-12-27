import type { Locale } from '@aster/i18n'
import type { Text } from './entry'
import type { Trigger } from './port'

export function timeOf(t: Text, locale: Locale, trigger?: Trigger) {
  const zone =
    trigger?.deadline?.timeZone ??
    trigger?.collection?.timeZone ??
    trigger?.schedule?.timeZone
  let clock: Intl.DateTimeFormat
  try {
    clock = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      hourCycle: 'h23',
      ...(zone !== undefined && { timeZone: zone }),
    })
  } catch {
    // The server can know a newer IANA name than this browser does.
    return () => t('autoTimeUnavailable')
  }
  return (iso: string) => {
    const time = clock.format(new Date(iso))
    return zone !== undefined && zone !== ''
      ? t('autoZonedTime', { time, zone })
      : time
  }
}
