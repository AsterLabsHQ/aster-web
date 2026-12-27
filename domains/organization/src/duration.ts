// A duration can reach 24:00. It is not a time of day.
export function durationText(minutes: number) {
  return (
    String(Math.floor(minutes / 60)) +
    ':' +
    String(minutes % 60).padStart(2, '0')
  )
}

export function durationMinutes(text: string) {
  if (!/^\d{1,2}:[0-5]\d$/.test(text)) return undefined
  const [hours, minutes] = text.split(':')
  const total = Number(hours) * 60 + Number(minutes)
  return total <= 1440 ? total : undefined
}
