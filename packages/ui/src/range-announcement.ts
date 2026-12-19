import { useLayoutEffect, useState } from 'react'

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 400)
  return () => {
    clearTimeout(timer)
  }
}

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
  function schedule(message: string) {
    announcement.schedule(() => {
      announce(message)
    })
  }
  return { schedule, cancel: announcement.cancel }
}
