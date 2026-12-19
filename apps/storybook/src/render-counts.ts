type RenderSource = 'grid' | 'bar' | 'lane' | 'title'

export function countRender(source: RenderSource, index: number) {
  const calls = (
    globalThis as typeof globalThis & {
      rowCalls?: [RenderSource, number][]
    }
  ).rowCalls
  calls?.push([source, index])
}

export function storyRows<Row>(
  source: Exclude<RenderSource, 'title'>,
  build: (index: number) => Row | undefined,
) {
  const get = cacheRows(build)
  return (index: number) => {
    countRender(source, index)
    return get(index)
  }
}

export function cacheRows<Row>(build: (index: number) => Row) {
  const rows = new Map<number, Row>()
  return (index: number) => {
    const cached = rows.get(index)
    if (cached !== undefined) return cached
    const row = build(index)
    if (row !== undefined) {
      if (rows.size >= 512) {
        const oldest = rows.keys().next()
        if (oldest.done !== true) rows.delete(oldest.value)
      }
      rows.set(index, row)
    }
    return row
  }
}
