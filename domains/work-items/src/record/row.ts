// The revision that a row of saves builds on. A person can decide the next save before the
// one before it is answered. That is fine as long as nobody else came between the two.
export function createRow() {
  let waiting = 0
  let revision: string | undefined
  return {
    // A row starts with what the person sees while no other save waits.
    join: (seen: string | undefined) => {
      if (waiting === 0) revision = seen
      waiting += 1
    },
    // How many saves still wait.
    leave: () => {
      waiting -= 1
      return waiting
    },
    read: () => revision,
    // `undefined` ends the row: its other saves belong to a state that is gone.
    move: (next: string | undefined) => {
      revision = next
    },
  }
}
