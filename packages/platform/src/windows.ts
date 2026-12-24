import {
  CancelledError,
  hashKey,
  useQueries,
  useQuery,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { useState } from 'react'
import { useScope } from './query-scope'
import type { CancellationSignal } from './resource-owner'

export type Window<Item> = {
  readonly items: readonly Item[]
  // How many items the whole answer has.
  readonly total: number
}

// The most windows that stay at hand while a person scrolls far.
const mostKept = 20

// The windows that hold the rows from `start` to `end`. Half a window more on either side
// is there before somebody scrolls to it.
export function windowsAround(
  start: number,
  end: number,
  size: number,
): readonly number[] {
  const first = Math.max(0, Math.floor((start - size / 2) / size))
  const last = Math.max(first, Math.floor((end + size / 2) / size))
  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
}

function sameList(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((one, index) => one === b.at(index))
}

// Changes the items that the session keeps of a list, and reads them again. An answer on
// the way is older than the change, so it is dropped.
export function changeKept<Item>(
  client: QueryClient,
  { all, windows }: { readonly all: QueryKey; readonly windows: QueryKey },
  update: ((item: Item) => Item) | undefined,
) {
  void client.cancelQueries({ queryKey: all })
  if (update)
    client.setQueriesData<Window<Item>>(
      { queryKey: windows },
      (kept) => kept && { ...kept, items: kept.items.map(update) },
    )
  return client.invalidateQueries({ queryKey: all })
}

type Shown<Question> = {
  readonly key: string
  readonly question: Question
  // What a person can see of it.
  readonly view: readonly number[]
  readonly kept: readonly number[]
}

// A long list that opens at any place. The server gives it in windows of one size. The
// answer to the question before stays until the new one is here.
export function useWindows<
  Item extends { readonly id: string },
  Question,
  Answer extends Window<Item> = Window<Item>,
>({
  list,
  question,
  size,
  read,
  opened,
  place,
}: {
  // The answers to every question about this list. They change together.
  readonly list: readonly unknown[]
  readonly question: Question
  readonly size: number
  readonly read: (
    question: Question,
    offset: number,
    signal: CancellationSignal,
  ) => Promise<Answer>
  // The place of this item is known without its window.
  readonly opened: string | undefined
  // `null`: the item does not belong to the answer.
  readonly place: (
    question: Question,
    id: string,
    signal: CancellationSignal,
  ) => Promise<number | null>
}) {
  const { client, key: keyOf, isActive } = useScope()
  const keys = {
    all: keyOf('window', ...list),
    windows: keyOf('window', ...list, 'part'),
  }
  function part(of: Question, index: number) {
    return {
      queryKey: [...keys.windows, of, index],
      queryFn: ({ signal }: { signal: CancellationSignal }) =>
        read(of, index * size, signal),
      staleTime: 0,
    }
  }
  const key = hashKey([question])
  const first = useQuery(part(question, 0))
  const [shown, setShown] = useState<Shown<Question>>()
  if (first.data && shown?.key !== key)
    setShown({ key, question, view: [0], kept: [0] })
  const parts = useQueries({
    queries: shown
      ? shown.kept.map((index) => ({
          ...part(shown.question, index),
          enabled: shown.view.includes(index),
        }))
      : [],
  })
  const held = new Map(
    shown?.kept.map((index, at) => [index, parts.at(at)?.data] as const),
  )
  function find(id: string) {
    for (const [index, window] of held) {
      const at = window?.items.findIndex((item) => item.id === id) ?? -1
      if (at >= 0) return index * size + at
    }
    return
  }
  const near = opened === undefined ? undefined : find(opened)
  const far = useQuery({
    queryKey: [...keys.all, 'place', shown?.question, opened],
    queryFn: ({ signal }) =>
      shown && opened !== undefined
        ? place(shown.question, opened, signal)
        : null,
    enabled: shown !== undefined && opened !== undefined && near === undefined,
    staleTime: 0,
  })
  const newest = parts.reduce<(typeof parts)[number] | undefined>(
    (latest, one) =>
      one.data && one.dataUpdatedAt > (latest?.dataUpdatedAt ?? 0)
        ? one
        : latest,
    undefined,
  )
  const failed = [first, ...parts].filter(({ status }) => status === 'error')
  // An answer that was dropped is asked for again.
  async function load(of: Question, index: number): Promise<Answer> {
    try {
      return await client.query({
        ...part(of, index),
        staleTime: Infinity,
      })
    } catch (error) {
      if (error instanceof CancelledError && isActive()) return load(of, index)
      throw error
    }
  }
  return {
    // The question that the items answer. Without one there is no answer yet.
    shown: shown?.question,
    key: shown?.key ?? key,
    // Another answer is on its way.
    busy: shown !== undefined && shown.key !== key && first.isFetching,
    // The newest window. Every one says what holds for the whole answer.
    latest: newest?.data,
    // Goes up with every answer.
    revision: newest?.dataUpdatedAt ?? 0,
    item: (index: number) =>
      held.get(Math.floor(index / size))?.items.at(index % size),
    locate: (id: string) =>
      find(id) ?? (id === opened ? (far.data ?? undefined) : undefined),
    // Something is missing or old. What is there stays.
    onRetry:
      failed.length > 0 && !failed.some(({ isFetching }) => isFetching)
        ? () => {
            for (const one of failed) void one.refetch()
          }
        : undefined,
    onRangeChange: (start: number, end: number) => {
      const view = windowsAround(start, end, size)
      setShown((current) => {
        if (!current || sameList(current.view, view)) return current
        const kept = [
          ...view,
          ...current.kept.filter((index) => !view.includes(index)),
        ].slice(0, Math.max(mostKept, view.length))
        return { ...current, view, kept }
      })
    },
    // The items from `start` to before `end`, also the ones that nobody has seen.
    range: async (start: number, end: number) => {
      if (!shown || end <= start) return []
      const from = Math.floor(start / size)
      const windows = await Promise.all(
        Array.from(
          { length: Math.floor((end - 1) / size) - from + 1 },
          (_, index) => load(shown.question, from + index),
        ),
      )
      const offset = from * size
      return windows
        .flatMap(({ items }) => items)
        .slice(start - offset, end - offset)
    },
    // The item as the session has it at this moment.
    get: (id: string) => {
      for (const [, window] of client.getQueriesData<Window<Item>>({
        queryKey: keys.windows,
      })) {
        const found = window?.items.find((item) => item.id === id)
        if (found) return found
      }
      return
    },
    change: (update: (item: Item) => Item) => changeKept(client, keys, update),
    refresh: () => changeKept<Item>(client, keys, undefined),
  }
}
