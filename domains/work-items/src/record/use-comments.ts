import type { ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import {
  useKeptPages,
  usePages,
  useQueue,
  useRefreshOf,
  type CancellationSignal,
} from '@aster/platform'
import { useState } from 'react'
import type { FilesApi, RecordFile } from '../files/api'
import { readyFiles, useFileDesk } from '../files/use-desk'
import { useDownload } from '../files/use-saved'
import { useRefusalToast } from '../use-saves'
import type {
  ReactionKey,
  RecordComment,
  RecordComments,
  RecordPlace,
  RecordsApi,
} from './api'
import {
  deletedComment,
  withChanged,
  withoutReply,
  withReply,
  type Wishes,
} from './comment-pages'
import { useRefusals } from './use-record'
import { useThreads } from './use-threads'

// Where the files of a new comment wait. Those of a reply wait at its thread.
export const draftPlace = 'draft'

export type UnsentComment = {
  readonly key: string
  readonly message: ComposerMessage & { readonly files: readonly RecordFile[] }
  // The comment that it answers.
  readonly parent?: string | undefined
  // Why the server does not have it. Without a reason it is on its way.
  readonly reason?: string | undefined
}
type Pressed = {
  readonly comment: string
  readonly key: ReactionKey
  readonly on: boolean
}

// The comments that start a thread, or what answers one of them.
function commentPages(
  api: RecordsApi,
  place: RecordPlace,
  parent: string | undefined,
) {
  const name = ['comments', place.projectId, place.recordId]
  return {
    kind: 'detail' as const,
    name: parent === undefined ? name : [...name, parent],
    staleTime: 0,
    read: (cursor: string | undefined, signal: CancellationSignal) =>
      api.listComments(place, parent, cursor, signal),
  }
}

// Everything that people say about one item. All replies of a thread load when somebody opens it.
export function useRecordComments(
  api: RecordsApi & { readonly files: FilesApi },
  place: RecordPlace,
  me: string,
) {
  const t = useMessages()
  const refusalText = useRefusals()
  const answer = useRefusalToast(t('recordCommentNotSent'))
  const download = useDownload()
  const answerReaction = useRefusalToast(t('recordReactionNotSaved'))
  const [draft, setDraft] = useState('')
  const [unsent, setUnsent] = useState<readonly UnsentComment[]>([])
  const [pressed, setPressed] = useState<readonly Pressed[]>([])
  const threads = useThreads()
  const desk = useFileDesk(api.files, place.projectId)
  const enqueue = useQueue()
  const enqueueReaction = useQueue()
  const keptPages = useKeptPages()
  const refreshOf = useRefreshOf()
  const pages = usePages(commentPages(api, place, undefined))
  const repliesOf = (root: string) => commentPages(api, place, root)
  const keptReplies = (root: string) =>
    keptPages<RecordComments>(repliesOf(root))

  // A thread shows its newest replies, and all of them once somebody opens it.
  function find(id: string) {
    const roots = pages.get().flatMap(({ items }) => items)
    const replies = roots.flatMap((root) => [
      ...(root.latestReplies ?? []),
      ...keptReplies(root.id)
        .get()
        .flatMap(({ items }) => items),
    ])
    return [...roots, ...replies].find((one) => one.id === id)
  }
  function change(
    { id, parentCommentId }: RecordComment,
    update: (comment: RecordComment) => RecordComment | undefined,
  ) {
    pages.change((page) => withChanged(page, id, update))
    if (parentCommentId !== undefined)
      keptReplies(parentCommentId).change((page) =>
        withChanged(page, id, update),
      )
  }
  // An answer to a change does not say what this person may do with the comment.
  function refresh(parent: string | undefined) {
    if (parent !== undefined) void refreshOf(repliesOf(parent))
    return pages.refresh()
  }
  function mark(key: string, change: Partial<UnsentComment>) {
    setUnsent((current) =>
      current.map((one) => (one.key === key ? { ...one, ...change } : one)),
    )
  }
  function forget(key: string) {
    setUnsent((current) => current.filter((one) => one.key !== key))
  }
  // The server refuses a mention of the author.
  function others<Message extends ComposerMessage>(message: Message) {
    const mentions = message.mentions.filter((id) => id !== me)
    return { ...message, mentions }
  }
  async function post({ key, message, parent }: UnsentComment) {
    const result = await api.addComment(place, key, others(message), parent)
    if (typeof result === 'string') return refusalText(result)
    if (parent === undefined)
      pages.change((page, index) =>
        index === 0
          ? {
              ...page,
              items: [
                result,
                ...page.items.filter(({ id }) => id !== result.id),
              ],
            }
          : page,
      )
    else {
      // Replies have the newest last, so it stands at the end once that is loaded.
      keptReplies(parent).change((page) =>
        page.nextCursor === undefined
          ? {
              ...page,
              items: [
                ...page.items.filter(({ id }) => id !== result.id),
                result,
              ],
            }
          : page,
      )
      pages.change((page) => withReply(page, parent, result))
    }
    forget(key)
    void refresh(parent)
    return
  }
  // Somebody else changed the comment first.
  async function overtaken({ parentCommentId }: RecordComment) {
    await refresh(parentCommentId)
    return t('recordCommentStale')
  }
  async function replace(id: string, message: ComposerMessage) {
    const found = find(id)
    if (!found) return t('placeGone')
    // The same text again, such as a second press.
    if (found.body === message.text) return
    const result = await api.correctComment(place, found, others(message))
    if (typeof result === 'string')
      return result === 'stale' ? overtaken(found) : refusalText(result)
    change(found, (one) => ({ ...one, ...result }))
    return
  }
  async function drop(id: string) {
    const found = find(id)
    if (!found) return
    const { parentCommentId } = found
    const refusal = await api.deleteComment(place, found)
    // Somebody else deleted it first.
    if (refusal !== undefined && refusal !== 'gone')
      return refusal === 'stale' ? overtaken(found) : refusalText(refusal)
    if (parentCommentId === undefined) change(found, deletedComment)
    else {
      pages.change((page) => withoutReply(page, parentCommentId, id))
      keptReplies(parentCommentId).change((page) =>
        withChanged(page, id, () => undefined),
      )
    }
    void refresh(parentCommentId)
    return
  }
  async function react({ comment: id, key, on }: Pressed) {
    const result = await api.react(place, id, key, on)
    if (typeof result === 'string') return refusalText(result)
    const found = find(id)
    if (found) change(found, (one) => ({ ...one, reactions: result }))
    return
  }
  // In the order of writing. The same key never adds a second comment.
  function send(one: UnsentComment) {
    void enqueue(async () => {
      const reason = await answer(post(one))
      if (reason !== undefined) mark(one.key, { reason })
    })
  }
  return {
    me,
    pages,
    repliesOf,
    threads,
    draft,
    setDraft,
    unsent,
    desk,
    download: (id: string) => {
      download(api.files.download(place, id))
    },
    discard: ({ key, message }: UnsentComment) => {
      forget(key)
      for (const { id } of message.files) desk.discard(id)
    },
    add: (text: ComposerMessage, parent?: string) => {
      const from = parent ?? draftPlace
      const message = { ...text, files: readyFiles(desk.of(from)) }
      desk.take(from)
      const one = { key: api.newKey(), message, parent }
      setUnsent((current) => [...current, one])
      if (parent !== undefined) threads.end(parent)
      send(one)
    },
    retry: (one: UnsentComment) => {
      mark(one.key, { reason: undefined })
      send(one)
    },
    correct: (id: string, message: ComposerMessage) =>
      enqueue(() => answer(replace(id, message))),
    // Resolves to the reason when the server refuses.
    remove: (id: string) => enqueue(() => drop(id)),
    // The last press on each reaction counts.
    wishesOf: (id: string): Wishes =>
      new Map(
        pressed
          .filter(({ comment }) => comment === id)
          .map(({ key, on }) => [key, on]),
      ),
    react: (comment: string, key: ReactionKey, on: boolean) => {
      const press = { comment, key, on }
      setPressed((current) => [...current, press])
      void enqueueReaction(async () => {
        await answerReaction(react(press))
        setPressed((current) => current.filter((one) => one !== press))
      })
    },
  }
}
export type RecordCommentsState = ReturnType<typeof useRecordComments>
