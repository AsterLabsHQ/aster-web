type Key = string | number
type Target = {
  readonly key: Key
  readonly row: number
  // The row has arrived, with its bars if it has any.
  readonly loaded: boolean
}

// Decides when the chart scrolls to the active bar: when another one becomes active,
// or once a chart that was hidden is measured.
export function createRevealTracker() {
  let canReveal = false
  let pending = false
  let key: Key = ''
  let waiting: number | undefined
  function mark(ready: boolean, handledKey: Key) {
    key = handledKey
    pending = !ready
    canReveal = ready
    waiting = undefined
  }
  return {
    mark,
    // The view follows the active bar again.
    follow() {
      waiting = undefined
    },
    // Keeps the view where it is, also when the first bar arrives later.
    stay({ key: handledKey, row, loaded }: Target) {
      mark(true, handledKey)
      waiting = loaded ? undefined : row
    },
    sync(
      showTimeline: boolean,
      ready: boolean,
      { key: nextKey, row, loaded }: Target,
      count: number,
      onReveal: () => void,
    ) {
      if (!showTimeline) {
        pending = true
        canReveal = false
        key = nextKey
        waiting = undefined
        return
      }
      // Shrinking the result clamps the cursor without a navigation request.
      const clamped =
        typeof key === 'number' && key >= count && nextKey === count - 1
      const targetChanged = key !== nextKey && !clamped
      key = nextKey
      const becameReady = !canReveal && ready
      if (targetChanged) {
        // The first row of an empty chart becomes active on its own. Any other was chosen.
        const arrived =
          waiting !== undefined && (waiting < 0 ? row <= 0 : waiting === row)
        waiting = arrived && !loaded ? row : undefined
        if (arrived) pending = false
        else if (ready) {
          pending = false
          onReveal()
        } else {
          pending = true
        }
      } else {
        if (loaded) waiting = undefined
        if (becameReady && pending) {
          pending = false
          onReveal()
        }
      }
      canReveal = ready
    },
  }
}
