function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}

export function setOffset(element: HTMLElement, value: number) {
  element.style.setProperty('--reorder-y', px(value, -16777216, 16777216))
}

export function rowHeight(row: HTMLElement) {
  return row.offsetHeight
}

export function scrollList(viewport: HTMLElement, delta: number) {
  if (delta !== 0) viewport.scrollBy(0, delta)
  return { top: viewport.scrollTop, height: viewport.clientHeight }
}
