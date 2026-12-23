export type CancellationSignal = {
  readonly aborted: boolean
  addEventListener: (
    type: 'abort',
    listener: () => void,
    options?: { once: boolean },
  ) => void
  removeEventListener: (type: 'abort', listener: () => void) => void
}

export class ResourceOwner {
  readonly #controller = new AbortController()
  readonly #cleanups = new Set<() => void>()

  get signal(): CancellationSignal {
    return this.#controller.signal
  }

  own(cleanup: () => void) {
    if (this.signal.aborted) {
      cleanup()
      return
    }
    this.#cleanups.add(cleanup)
  }

  async run<T>(
    job: (signal: CancellationSignal) => Promise<T>,
    commit: (value: T) => void,
  ) {
    const active = () => !this.signal.aborted
    if (!active()) return
    let result: T
    try {
      result = await job(this.signal)
    } catch (error) {
      if (!active()) return
      throw error
    }
    if (active()) commit(result)
  }

  dispose() {
    if (this.signal.aborted) return
    this.#controller.abort()
    const failures: unknown[] = []
    for (const cleanup of [...this.#cleanups].reverse()) {
      try {
        cleanup()
      } catch (error) {
        failures.push(error)
      }
    }
    this.#cleanups.clear()
    if (failures.length) throw new AggregateError(failures, 'RESOURCE_DISPOSE')
  }
}
