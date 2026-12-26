import type { Choice } from './picker-items'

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
  const known = zones.some((zone) => zone.id === current)
  return known ? zones : [timeZone(current), ...zones]
}
