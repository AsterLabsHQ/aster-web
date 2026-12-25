import { useCallback, useState } from 'react'
import { usePartFocus } from './grid-focus'

export function useGridFocus() {
  const part = usePartFocus<HTMLTableElement>()
  function capture(id: number) {
    part.node?.setPointerCapture(id)
  }
  return { ...part, capture }
}

export function useGridMetrics() {
  const [headerNode, setHeaderNode] = useState<HTMLTableSectionElement | null>(
    null,
  )
  const [sampleNode, setSampleNode] = useState<HTMLDivElement | null>(null)
  const header = useCallback((element: HTMLTableSectionElement | null) => {
    setHeaderNode(element)
  }, [])
  const sample = useCallback((element: HTMLDivElement | null) => {
    setSampleNode(element)
  }, [])
  return { header, headerNode, sample, sampleNode }
}
