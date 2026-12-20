function px(value: number, min: number, max: number): string {
  const v = Math.max(min, Math.min(max, value))
  return `${String(v)}px`
}

export function positionBoardOverlay(
  element: HTMLElement,
  x: number,
  y: number,
) {
  element.style.setProperty('--board-x', px(x, -16777216, 16777216))
  element.style.setProperty('--board-y', px(y, -16777216, 16777216))
}

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 600)
  return () => {
    clearTimeout(timer)
  }
}

function onWindowExit(cancel: () => void) {
  addEventListener('blur', cancel)
  return () => {
    removeEventListener('blur', cancel)
  }
}

function listen(card: HTMLElement, dragging: () => boolean) {
  function move(event: TouchEvent) {
    if (dragging()) event.preventDefault()
  }
  card.addEventListener('touchmove', move, { passive: false })
  return () => {
    card.removeEventListener('touchmove', move)
  }
}

export {
  afterPause as boardHover,
  afterPause as afterBoardReturn,
  onWindowExit as onBoardWindowExit,
  listen as watchBoardTouch,
}
