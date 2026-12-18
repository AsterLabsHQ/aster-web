function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}

export function setColumnWidth(element: HTMLElement, value: number) {
  element.style.setProperty('--column-width', px(value, 8, 4096))
}

export function setGridHeight(element: HTMLElement, value: number) {
  element.style.setProperty('--grid-height', px(value, 0, 16777216))
}

export function setRowY(element: HTMLElement, value: number) {
  element.style.setProperty('--row-y', px(value, 0, 16777216))
}

export function setSpacerWidth(element: HTMLElement, value: number) {
  element.style.setProperty('--spacer-width', px(value, 0, 65536))
}

export function setPinnedStart(element: HTMLElement, value: number) {
  element.style.setProperty('--pinned-start', px(value, 0, 8192))
}

export function setGridX(element: HTMLElement, value: number) {
  element.style.setProperty('--grid-x', px(value, -65536, 0))
}
