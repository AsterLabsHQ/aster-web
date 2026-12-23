function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}

export function setLaneY(element: HTMLElement, value: number) {
  element.style.setProperty('--lane-y', px(value, 0, 16777216))
}

export function setLaneHeight(element: HTMLElement, value: number) {
  element.style.setProperty('--lane-height', px(value, 24, 65536))
}

export function setTimelineHeight(element: HTMLElement, value: number) {
  element.style.setProperty('--timeline-height', px(value, 0, 16777216))
}

export function setTimelineWidth(element: HTMLElement, value: number) {
  element.style.setProperty('--timeline-width', px(value, 0, 16777216))
}

export function setTimelineX(element: HTMLElement, value: number) {
  element.style.setProperty('--timeline-x', px(value, -16777216, 0))
}

export function setBarX(element: HTMLElement, value: number) {
  element.style.setProperty('--bar-x', px(value, 0, 16777216))
}

// The dates beside a bar stay in view, on either side of where they stand.
export function setLabelX(element: HTMLElement, value: number) {
  element.style.setProperty('--label-x', px(value, -16777216, 16777216))
}

export function setBarWidth(element: HTMLElement, value: number) {
  element.style.setProperty('--bar-width', px(value, 1, 16777216))
}
