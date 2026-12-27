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

// How many windows are read at once when a person chooses many items.
const mostAtOnce = 6

// The windows that hold the rows from `start` to `end`. Half a window more on either side
// is there before somebody scrolls to it. Behind the last item there is nothing to read.
export function windowsAround(
  start: number,
  end: number,
  size: number,
  total: number,
): readonly number[] {
  const most = Math.max(0, Math.ceil(total / size) - 1)
  const first = Math.min(
    most,
    Math.max(0, Math.floor((start - size / 2) / size)),
  )
  const last = Math.min(
    most,
    Math.max(first, Math.floor((end + size / 2) / size)),
  )
  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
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
    client.setQueriesData<Window<Item>>({ queryKey: windows }, (kept) => {
      const items = kept?.items.map(update)
      // A window without the item is as old as before.
      return items?.some((item, index) => item !== kept?.items.at(index)) ===
        true
        ? kept && { ...kept, items }
        : undefined
    })
  return client.invalidateQueries({ queryKey: all })
}

type Shown<Question> = {
  readonly key: string
  readonly question: Question
  // The rows that a person can see.
  readonly start: number
  readonly end: number
  // How many items there were in the newest answer.
  readonly total: number
  // The windows from before that stay at hand.
  readonly kept: readonly number[]
}

// Several independent viewports can show the same result. A section's count is
// known before any of its windows are needed.
type Section<Question> = {
  readonly id: string
  readonly question: Question
  readonly total: number
  readonly start: number
  readonly end: number
}

export function sectionWindows<Question>(
  sections: readonly Section<Question>[],
  size: number,
) {
  return sections.flatMap(({ id, question, start, end, total }) =>
    start >= end || start >= total
      ? []
      : windowsAround(start, end, size, total).map((index) => ({
          section: id,
          question,
          index,
          enabled: true,
        })),
  )
}

// An answer that was dropped is asked for again.
async function untilAnswered<Answer>(
  ask: () => Promise<Answer>,
  isActive: () => boolean,
): Promise<Answer> {
  try {
    return await ask()
  } catch (error) {
    if (error instanceof CancelledError && isActive())
      return untilAnswered(ask, isActive)
    throw error
  }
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
  sections,
}: {
  // The answers to every question about this list. They change together.
  readonly list: readonly unknown[]
  readonly question: Question
  readonly sections?: readonly Section<Question>[] | undefined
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
  const [shown, setShown] = useState<Shown<Question>>()
  if (sections && shown) setShown(undefined)
  const answered = shown?.key === key
  const first = useQuery({
    ...part(question, 0),
    enabled: !sections && !answered,
  })
  if (!sections && first.data && !answered)
    setShown({
      key,
      question,
      start: 0,
      end: 0,
      total: first.data.total,
      kept: [],
    })
  const view = shown
    ? windowsAround(shown.start, shown.end, size, shown.total)
    : []
  const indices = [
    ...view,
    ...(shown?.kept.filter((index) => !view.includes(index)) ?? []),
  ].slice(0, Math.max(mostKept, view.length))
  const requests = sections
    ? sectionWindows(sections, size)
    : shown
      ? indices.map((index) => ({
          section: undefined,
          index,
          question: shown.question,
          enabled: view.includes(index),
        }))
      : []
  const parts = useQueries({
    queries: requests.map(({ question: of, index, enabled }) => ({
      ...part(of, index),
      enabled,
      // The first window was read just now.
      refetchOnMount: ({ state }: { state: { isInvalidated: boolean } }) =>
        state.isInvalidated,
    })),
  })
  const held = new Map<string | undefined, Map<number, Answer>>()
  const positions = new Map<string, Map<string | undefined, number>>()
  // Multiple occurrences point at the same row in the newest mounted window.
  const current = new Map<string, { item: Item; time: number }>()
  requests.forEach(({ section, index }, at) => {
    const result = parts.at(at)
    if (!result?.data) return
    const windows = held.get(section) ?? new Map<number, Answer>()
    held.set(section, windows.set(index, result.data))
    result.data.items.forEach((item, offset) => {
      const places =
        positions.get(item.id) ?? new Map<string | undefined, number>()
      if (!places.has(section)) places.set(section, index * size + offset)
      positions.set(item.id, places)
      if ((current.get(item.id)?.time ?? -1) < result.dataUpdatedAt)
        current.set(item.id, { item, time: result.dataUpdatedAt })
    })
  })
  const find = (id: string, section?: string) => positions.get(id)?.get(section)
  const near = opened === undefined ? undefined : find(opened)
  const far = useQuery({
    queryKey: [...keys.all, 'place', shown?.question, opened],
    queryFn: ({ signal }) =>
      shown && opened !== undefined
        ? place(shown.question, opened, signal)
        : null,
    enabled:
      !sections &&
      shown !== undefined &&
      opened !== undefined &&
      near === undefined,
    staleTime: 0,
    // The place from an earlier visit can be another one now.
    gcTime: 0,
  })
  const newest = parts.reduce<(typeof parts)[number] | undefined>(
    (latest, one) =>
      one.data && one.dataUpdatedAt > (latest?.dataUpdatedAt ?? 0)
        ? one
        : latest,
    undefined,
  )
  const total = newest?.data?.total
  if (!sections && shown && total !== undefined && total !== shown.total)
    setShown({ ...shown, total })
  const failed = [
    ...(sections || answered ? [] : [first]),
    ...(!sections && near === undefined && opened !== undefined ? [far] : []),
    ...parts.slice(0, sections ? requests.length : view.length),
  ].filter(({ status }) => status === 'error')
  async function load(of: Question, index: number): Promise<Answer> {
    return untilAnswered(
      () => client.query({ ...part(of, index), staleTime: Infinity }),
      isActive,
    )
  }
  return {
    // The question that the items answer. Without one there is no answer yet.
    shown: sections ? question : shown?.question,
    key: sections ? key : (shown?.key ?? key),
    // Another answer is on its way.
    busy: !sections && shown !== undefined && !answered && first.isFetching,
    // The newest window. Every one says what holds for the whole answer.
    latest: newest?.data,
    // Goes up with every answer.
    revision: newest?.dataUpdatedAt ?? 0,
    item: (index: number, section?: string) => {
      const item = held
        .get(section)
        ?.get(Math.floor(index / size))
        ?.items.at(index % size)
      return item && current.get(item.id)?.item
    },
    visible: (id: string) => current.get(id)?.item,
    // The items at hand, first those that a person can see.
    ids: () => [...current.keys()],
    locate: (id: string, section?: string) =>
      find(id, section) ??
      (!sections && id === opened ? (far.data ?? undefined) : undefined),
    // Something is missing or old. What is there stays.
    onRetry:
      failed.length > 0 && !failed.some(({ isFetching }) => isFetching)
        ? () => {
            for (const one of failed) void one.refetch()
          }
        : undefined,
    onRangeChange: (start: number, end: number) => {
      setShown((current) => {
        if (!current || (current.start === start && current.end === end))
          return current
        const { question: of, total: known } = current
        const before = windowsAround(current.start, current.end, size, known)
        // A window that is still on its way is dropped, so it holds up no other one.
        const kept = [
          ...before,
          ...current.kept.filter((index) => !before.includes(index)),
        ].filter(
          (index) =>
            client.getQueryData([...keys.windows, of, index]) !== undefined,
        )
        return { ...current, start, end, kept: kept.slice(0, mostKept) }
      })
    },
    // The items from `start` to before `end`, also the ones that nobody has seen.
    range: async (start: number, end: number, section?: string) => {
      const answer = sections
        ? sections.find(({ id }) => id === section)
        : shown
      if (!answer || end <= start) return []
      const of = answer.question
      const from = Math.floor(start / size)
      const count = Math.floor((end - 1) / size) - from + 1
      const windows: Answer[] = []
      while (windows.length < count) {
        const next = from + windows.length
        windows.push(
          ...(await Promise.all(
            Array.from(
              { length: Math.min(mostAtOnce, count - windows.length) },
              (_, index) => load(of, next + index),
            ),
          )),
        )
      }
      return windows.flatMap(({ items }, index) => {
        const offset = (from + index) * size
        return items.slice(Math.max(0, start - offset), end - offset)
      })
    },
    // The item as the session has it at this moment.
    get: (id: string) => {
      for (const query of client
        .getQueryCache()
        .findAll({ queryKey: keys.windows })
        .filter(({ state }) => !state.isInvalidated)
        .toSorted((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)) {
        const window = client.getQueryData<Answer>(query.queryKey)
        const found = window?.items.find((item) => item.id === id)
        if (found) return found
      }
      return
    },
    // The newest window as the session has it at this moment.
    newest: () =>
      client
        .getQueryCache()
        .findAll({ queryKey: keys.windows })
        .filter(({ state }) => !state.isInvalidated)
        .toSorted((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
        .map(({ queryKey }) => client.getQueryData<Answer>(queryKey))
        .find((window) => window !== undefined),
    change: (update: (item: Item) => Item) => changeKept(client, keys, update),
    refresh: () => changeKept<Item>(client, keys, undefined),
  }
}
