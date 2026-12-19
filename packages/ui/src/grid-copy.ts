import { useEffectEvent, useLayoutEffect } from 'react'

type Copy = () => { text: string; html: string; json: string } | undefined

function listen(gridRoot: HTMLTableElement, copy: Copy) {
  const doc = gridRoot.ownerDocument
  function onCopy(event: ClipboardEvent) {
    if (doc.activeElement !== gridRoot) return
    const data = event.clipboardData
    if (!data) return
    const formats = copy()
    if (!formats) return
    event.preventDefault()
    data.setData('text/plain', formats.text)
    data.setData('text/html', formats.html)
    data.setData('application/x-aster-cells+json', formats.json)
  }
  doc.addEventListener('copy', onCopy)
  return () => {
    doc.removeEventListener('copy', onCopy)
  }
}

export function useGridCopy(gridRoot: HTMLTableElement | null, copy: Copy) {
  const read = useEffectEvent(copy)
  useLayoutEffect(() => {
    if (gridRoot) return listen(gridRoot, read)
  }, [gridRoot])
}
