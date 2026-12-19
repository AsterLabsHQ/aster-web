import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { build, type PluginOption } from 'vite'
import * as gridEntry from '../../packages/grid/src'
import {
  computeRevealOffset,
  createWindowAxis,
  createWindowStore,
} from '../../packages/grid/src/window'
import {
  ariaIndices,
  mountedIndices,
  navigate,
  windowRange,
} from '../../packages/grid/src/navigation'

it('documents the approved candidate list dependency', () => {
  const guide = readFileSync('packages/ui/AGENTS.md', 'utf8')
  expect(guide).toMatch(/Virtual candidate lists.*@tanstack\/virtual-core/)
  expect(guide).not.toContain('@tanstack/react-virtual')
})

it.each(['grid.tsx', 'window.ts'])(
  'rejects a compiled story missing the %s transform',
  async (missing) => {
    const { compiler } = await vi.importActual<{
      compiler: () => PluginOption[]
    }>('../../apps/storybook/vite-compiler')
    const modules = [
      'packages/ui/src/controls.tsx',
      'apps/storybook/src/grid.stories.tsx',
      'packages/grid/src/grid.tsx',
      'packages/grid/src/window.ts',
      'apps/storybook/src/timeline.stories.tsx',
      'packages/timeline/src/timeline.tsx',
    ]
    const run = build({
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        rolldownOptions: {
          input: modules.filter(
            (id) => !id.endsWith('packages/grid/src/' + missing),
          ),
          external: ['react/compiler-runtime'],
        },
      },
      plugins: [
        {
          name: 'compiled-fixture',
          enforce: 'pre',
          resolveId(id) {
            if (modules.includes(id)) return '\0fixture/' + id
          },
          load(id) {
            if (id.startsWith('\0fixture/'))
              return 'import {c} from "react/compiler-runtime";export {c}'
          },
        },
        ...compiler(),
      ],
    })
    await expect(run).rejects.toThrow(
      'Missing compiled module packages/grid/src/' + missing,
    )
  },
)

describe('virtual window snapshots', () => {
  it('keeps the item list when only the visible range or distant measurements change', () => {
    const store = createWindowStore()
    const notify = vi.fn()
    store.subscribe(notify)
    const item = { key: 0, index: 0, start: 0, end: 40, size: 40, lane: 0 }
    function publish(
      endIndex: number,
      start: number,
      count = 100,
      size = 4000,
    ) {
      const other = { ...item, index: 50, key: 50, start, end: start + 40 }
      store.publish(
        [item],
        size,
        { startIndex: 0, endIndex },
        count,
        new Map([[50, other]]),
        new Set([50]),
      )
    }
    publish(8, 2000)
    const initial = store.getSnapshot()
    publish(9, 2000)
    expect(store.getSnapshot().range?.endIndex).toBe(9)
    publish(9, 2004)
    expect(store.getSnapshot().measurements?.get(50)?.start).toBe(2004)
    expect(initial.measurements?.get(50)?.start).toBe(2000)
    publish(9, 2004, 101)
    publish(9, 2004, 101, 4044)
    publish(9, 2004, 101, 4044)
    expect(store.getSnapshot().items).toBe(initial.items)
    expect(notify).toHaveBeenCalledTimes(5)
  })

  it('publishes a new identity only on change and detaches old measurements', () => {
    const store = createWindowStore()
    const initial = store.getSnapshot()
    expect(store.getSnapshot()).toBe(initial)
    const observations: (typeof initial)[] = []
    const unsubscribe = store.subscribe(() => {
      observations.push(store.getSnapshot())
    })
    const item = { key: 0, index: 0, start: 36, end: 76, size: 40, lane: 0 }
    const range = { startIndex: 0, endIndex: 10 }
    store.publish([item], 400000, range, 10000)
    const comfortable = store.getSnapshot()
    expect(comfortable).not.toBe(initial)
    expect(store.getSnapshot()).toBe(comfortable)
    expect(observations.at(0)).toBe(comfortable)

    item.size = 32
    item.end = 68
    range.endIndex = 13
    store.publish([item], 320000, range, 10000)
    const compact = store.getSnapshot()
    expect(compact).not.toBe(comfortable)
    expect(store.getSnapshot()).toBe(compact)
    expect(observations.at(1)).toBe(compact)
    expect(compact.items.at(0)?.size).toBe(32)
    expect(compact.totalSize).toBe(320000)
    expect(compact.range?.endIndex).toBe(13)
    expect(comfortable.items.at(0)?.size).toBe(40)
    expect(comfortable.range?.endIndex).toBe(10)

    store.publish([{ ...item }], 320000, { ...range }, 10000)
    expect(store.getSnapshot()).toBe(compact)
    expect(observations).toHaveLength(2)

    function measure() {
      store.publish(
        [item],
        320000,
        range,
        10000,
        new Map([[0, { ...item }]]),
        new Set([0]),
      )
    }
    measure()
    const measured = store.getSnapshot()
    measure()
    expect(store.getSnapshot()).toBe(measured)
    expect(measured.items).toBe(compact.items)
    item.start++
    measure()
    expect(store.getSnapshot().measurements?.get(0)?.start).toBe(37)
    expect(measured.measurements?.get(0)?.start).toBe(36)

    unsubscribe()
    store.publish([], 0, null, 0)
    expect(observations).toHaveLength(4)
  })

  it('keeps createWindowStore internal and reveals sub-ranges inside tall rows', () => {
    expect('createWindowStore' in gridEntry).toBe(false)
    // Tall 15-sub-lane row (height 492) in a 424 px viewport: sub-lane 14 at [454, 482].
    expect(computeRevealOffset(454, 482, 0, 424)).toBe(58)
    // Sub-lane already visible stays put.
    expect(computeRevealOffset(100, 128, 58, 424)).toBeNull()
    // Sub-lane above current scroll scrolls up to its start.
    expect(computeRevealOffset(6, 34, 58, 424)).toBe(6)
    // Target wider than viewport aligns to start.
    expect(computeRevealOffset(200, 800, 0, 424)).toBe(200)
    // Zero-size viewport is a no-op.
    expect(computeRevealOffset(454, 482, 0, 0)).toBeNull()
  })

  it('forwards scrollToOffset behavior while keeping revealRange instant', () => {
    expect('createWindowAxis' in gridEntry).toBe(false)
    const scrollToOffset = vi.fn()
    const instance: Parameters<typeof createWindowAxis>[0] = {
      measureElement: vi.fn(),
      measure: vi.fn(),
      scrollToIndex: vi.fn(),
      scrollToOffset,
      scrollOffset: 0,
      options: { horizontal: true, count: 60, scrollPaddingEnd: 0 },
      getVirtualItems: () => [],
      getOffsetForIndex: () => undefined,
    }
    const axis = createWindowAxis(instance, () => 400)

    const vertical = createWindowAxis(
      {
        ...instance,
        options: { horizontal: false, count: 60, scrollPaddingEnd: 76 },
        getOffsetForIndex: () => [300, 'start'],
      },
      () => 400,
    )
    vertical.revealItemSubRange(5, 0, 40)
    expect(scrollToOffset).toHaveBeenCalledWith(16)
    scrollToOffset.mockClear()

    axis.scrollToOffset(240)
    expect(scrollToOffset).toHaveBeenLastCalledWith(240, { behavior: 'auto' })

    axis.scrollToOffset(680, 'smooth')
    expect(scrollToOffset).toHaveBeenLastCalledWith(680, {
      behavior: 'smooth',
    })

    axis.revealRange(500, 620)
    expect(scrollToOffset).toHaveBeenLastCalledWith(220)
  })
})

describe('display windows', () => {
  it('clips six rows of overscan to the half-open dataset bounds', () => {
    expect(windowRange({ startIndex: 0, endIndex: 9 }, 100)).toEqual({
      start: 0,
      end: 16,
    })
    expect(windowRange({ startIndex: 90, endIndex: 99 }, 100)).toEqual({
      start: 84,
      end: 100,
    })
    expect(windowRange({ startIndex: 0, endIndex: 0 }, 0)).toEqual({
      start: 0,
      end: 0,
    })
  })
  it('adds at most one detached active index in order', () => {
    const range = { startIndex: 5, endIndex: 6, overscan: 1, count: 20 }
    expect(mountedIndices(range, 0)).toEqual([0, 4, 5, 6, 7])
    expect(mountedIndices(range, 19)).toEqual([4, 5, 6, 7, 19])
    for (const index of [-1, 4, 5, 7, 20])
      expect(mountedIndices(range, index)).toEqual([4, 5, 6, 7])
  })
})

describe('APG navigation', () => {
  const at = { row: 7, column: 3 }
  const press = (key: string, ctrlKey = false) =>
    navigate({ key, ctrlKey }, at, 20, 8, 9)
  it('moves and pages within bounds', () => {
    expect(press('ArrowUp')).toEqual({ row: 6, column: 3 })
    expect(press('ArrowDown')).toEqual({ row: 8, column: 3 })
    expect(press('ArrowLeft')).toEqual({ row: 7, column: 2 })
    expect(press('ArrowRight')).toEqual({ row: 7, column: 4 })
    expect(press('PageUp')).toEqual({ row: 0, column: 3 })
    expect(press('PageDown')).toEqual({ row: 16, column: 3 })
    expect(press('Home')).toEqual({ row: 7, column: 0 })
    expect(press('End')).toEqual({ row: 7, column: 7 })
    expect(press('Home', true)).toEqual({ row: -1, column: 0 })
    expect(press('End', true)).toEqual({ row: 19, column: 7 })
    expect(press('Tab')).toBeUndefined()
  })
  it('distinguishes row actions and gives tree expansion priority', () => {
    expect(press(' ')).toBe('toggle')
    expect(navigate({ key: ' ', shiftKey: true }, at, 20, 8, 9)).toBe('select')
    expect(press('Enter')).toBe('activate')
    expect(press('F2')).toBe('edit')
    expect(navigate({ key: 'F2' }, { row: -1, column: 0 }, 20, 8, 9)).toBe(
      'resize',
    )
    expect(navigate({ key: 'F2' }, { row: -1, column: 3 }, 20, 8, 9)).toBe(
      'resize',
    )
    expect(navigate({ key: 'ArrowRight' }, at, 20, 8, 9, false)).toBe('expand')
    expect(navigate({ key: 'ArrowLeft' }, at, 20, 8, 9, true)).toBe('expand')
    expect(navigate({ key: 'ArrowLeft' }, at, 20, 8, 9, false)).toEqual({
      row: 7,
      column: 2,
    })
  })
  it('counts the header and selection column once', () => {
    expect(ariaIndices({ row: -1, column: 0 })).toEqual({
      rowIndex: 1,
      colIndex: 1,
    })
    expect(ariaIndices({ row: 9999, column: 30 })).toEqual({
      rowIndex: 10001,
      colIndex: 31,
    })
  })
})
