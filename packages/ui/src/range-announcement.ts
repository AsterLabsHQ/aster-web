import { useCallback, useLayoutEffect, useState } from 'react'

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 400)
  return () => {
    clearTimeout(timer)
  }
}

export { afterPause }

function createAnnouncement() {
  let stop: (() => void) | undefined
  function cancel() {
    stop?.()
    stop = undefined
  }
  function schedule(deliver: () => void) {
    cancel()
    stop = afterPause(deliver)
  }
  return { schedule, cancel }
}

export function useRangeAnnouncement(announce: (message: string) => void) {
  const [announcement] = useState(createAnnouncement)
  useLayoutEffect(() => announcement.cancel, [announcement])
  const schedule = useCallback(
    (message: string) => {
      announcement.schedule(() => {
        announce(message)
      })
    },
    [announcement, announce],
  )
  return { schedule, cancel: announcement.cancel }
}
