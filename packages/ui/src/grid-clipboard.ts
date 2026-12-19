import { useEffectEvent, useLayoutEffect } from 'react'

type Formats = { text: string; html: string; json: string }
type Clipboard = {
  copy: (cut: boolean) => Formats | undefined
  cut: (() => void) | undefined
  paste: ((data: Partial<Formats>) => void) | undefined
}

function listen(gridRoot: HTMLTableElement, actions: () => Clipboard) {
  const doc = gridRoot.ownerDocument
  function handle(event: ClipboardEvent) {
    if (doc.activeElement !== gridRoot) return
    const data = event.clipboardData
    const { copy, cut, paste } = actions()
    if (event.type === 'paste') {
      if (!paste) return
      event.preventDefault()
      if (!data) paste({})
      else if (data.types.includes('application/x-aster-cells+json'))
        paste({ json: data.getData('application/x-aster-cells+json') })
      else if (data.types.includes('text/plain'))
        paste({ text: data.getData('text/plain') })
      else if (data.types.includes('text/html'))
        paste({ html: data.getData('text/html') })
      else paste({})
      return
    }
    if (!data || (event.type === 'cut' && !cut)) return
    const formats = copy(event.type === 'cut')
    if (!formats) return
    event.preventDefault()
    data.setData('text/plain', formats.text)
    data.setData('text/html', formats.html)
    data.setData('application/x-aster-cells+json', formats.json)
    if (event.type === 'cut') cut?.()
  }
  doc.addEventListener('copy', handle)
  doc.addEventListener('cut', handle)
  doc.addEventListener('paste', handle)
  return () => {
    doc.removeEventListener('copy', handle)
    doc.removeEventListener('cut', handle)
    doc.removeEventListener('paste', handle)
  }
}

export function useGridClipboard(
  gridRoot: HTMLTableElement | null,
  actions: Clipboard,
) {
  const read = useEffectEvent(() => actions)
  useLayoutEffect(() => {
    if (gridRoot) return listen(gridRoot, read)
  }, [gridRoot])
}
