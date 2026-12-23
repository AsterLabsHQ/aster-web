function ignore() {
  // The caller has the answer.
}

// Runs one step after the other. A step that failed does not hold up the next one.
export function createQueue() {
  let last: Promise<unknown> = Promise.resolve()
  return <Value>(step: () => Promise<Value>) => {
    const result = last.then(step)
    last = result.then(ignore, ignore)
    return result
  }
}
