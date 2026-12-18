function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}

export function setPaneWidth(element: HTMLElement, value: number) {
  element.style.setProperty('--pane-width', px(value, 0, 8192))
}
