import type { Message } from '@aster/i18n/work-items'
import type { IconName } from '@aster/ui/icons'
import type {
  LifecycleApi,
  LifecycleRefusal,
  RecordDetail,
  RecordPlace,
  RecordSnapshot,
  TerminationReason,
} from './api'

type Right = Exclude<RecordDetail['lifecycleActions'][number], 'changeType'>
export type ActionInput = { readonly note?: string; readonly reasonId?: string }

type Look = {
  readonly icon: IconName
  readonly tone: 'default' | 'destructive'
  readonly text: Message
  readonly order: number
}

type Target = { api: LifecycleApi; place: RecordPlace }
type Write = Target & ActionInput & { revision: string }

type Command<Kind extends Right> = Look & {
  readonly kind: Kind
  readonly ask: Kind extends 'delete'
    ? 'confirmation'
    : 'nothing' | 'note' | 'reason'
  readonly tone: Kind extends 'delete' ? 'destructive' : 'default'
  readonly ends?: 'freeze' | 'termination' | 'archivedAt'
  readonly call: (
    request: Write,
  ) => Promise<RecordSnapshot | LifecycleRefusal | undefined>
}
type Copy = Look & {
  readonly kind: 'copy'
  readonly ask: 'nothing'
  readonly call: (request: {
    api: LifecycleApi
    href: string
  }) => Promise<boolean>
}

export type MenuAction = Registry[Right | 'copy']

type Registry = { readonly [Kind in Right]: Command<Kind> } & {
  readonly copy: Copy
} & {
  readonly [Kind in 'follow' | 'unfollow']: Look & {
    readonly kind: Kind
    readonly ask: 'nothing'
    readonly call: (request: Target) => ReturnType<LifecycleApi['follow']>
  }
} & {
  readonly recover: Look & {
    readonly kind: 'recover'
    readonly ask: 'nothing'
    readonly call: (request: Write) => ReturnType<LifecycleApi['recover']>
  }
}

// A detail form grants the commands. Following belongs to the reader, and
// recovery needs a separate grant and revision from the project recycle bin.
export const lifecycle: Registry = {
  follow: {
    kind: 'follow',
    icon: 'Star',
    tone: 'default',
    text: 'itemFollow',
    order: 0,
    ask: 'nothing',
    call: ({ api, place }) => api.follow(place, true),
  },
  unfollow: {
    kind: 'unfollow',
    icon: 'Star',
    tone: 'default',
    text: 'itemFollowing',
    order: 0,
    ask: 'nothing',
    call: ({ api, place }) => api.follow(place, false),
  },
  copy: {
    kind: 'copy',
    icon: 'Link',
    tone: 'default',
    text: 'itemCopyLink',
    order: 1,
    ask: 'nothing',
    call: ({ api, href }) => api.copyLink(href),
  },
  freeze: {
    kind: 'freeze',
    icon: 'Pause',
    tone: 'default',
    text: 'itemFreeze',
    order: 2,
    ask: 'note',
    call: ({ api, place, revision, note }) =>
      api.freeze(place, { revision, ...(note !== undefined && { note }) }),
  },
  unfreeze: {
    kind: 'unfreeze',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'itemUnfreeze',
    order: 2,
    ask: 'nothing',
    ends: 'freeze',
    call: ({ api, place, revision }) => api.unfreeze(place, { revision }),
  },
  terminate: {
    kind: 'terminate',
    icon: 'X',
    tone: 'default',
    text: 'itemTerminate',
    order: 3,
    ask: 'reason',
    call: ({ api, place, revision, note, reasonId }) =>
      api.terminate(place, {
        revision,
        ...(reasonId !== undefined && { reasonId }),
        ...(note !== undefined && { note }),
      }),
  },
  resume: {
    kind: 'resume',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'itemResume',
    order: 3,
    ask: 'nothing',
    ends: 'termination',
    call: ({ api, place, revision }) => api.resume(place, { revision }),
  },
  archive: {
    kind: 'archive',
    icon: 'Box',
    tone: 'default',
    text: 'itemArchive',
    order: 4,
    ask: 'nothing',
    call: ({ api, place, revision }) => api.archive(place, { revision }),
  },
  unarchive: {
    kind: 'unarchive',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'itemUnarchive',
    order: 4,
    ask: 'nothing',
    ends: 'archivedAt',
    call: ({ api, place, revision }) => api.unarchive(place, { revision }),
  },
  delete: {
    kind: 'delete',
    icon: 'Minus',
    tone: 'destructive',
    text: 'recycleMove',
    order: 5,
    ask: 'confirmation',
    call: ({ api, place, revision }) => api.delete(place, revision),
  },
  recover: {
    kind: 'recover',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'recycleUndo',
    order: 6,
    ask: 'nothing',
    call: ({ api, place, revision }) => api.recover(place, revision),
  },
}

const menu = Object.values(lifecycle)
  .filter(
    (action): action is MenuAction =>
      action.kind !== 'follow' &&
      action.kind !== 'unfollow' &&
      action.kind !== 'recover',
  )
  .sort((a, b) => a.order - b.order)

export function actionsFor(
  rights: RecordDetail['lifecycleActions'],
): MenuAction[] {
  return menu.filter(({ kind }) => kind === 'copy' || rights.includes(kind))
}

export function availableReasons(reasons: readonly TerminationReason[]) {
  return reasons.filter(({ disabled }) => disabled !== true)
}

export function itemAccess(
  record: Pick<RecordSnapshot, 'freeze' | 'termination' | 'archivedAt'>,
  viewer: boolean,
) {
  const comments = !viewer && record.archivedAt === undefined
  return {
    comments,
    edit:
      comments &&
      record.freeze === undefined &&
      record.termination === undefined,
  }
}

export function lifecycleMessage(reason: LifecycleRefusal): Message {
  switch (reason) {
    case 'stale':
      return 'recordStale'
    case 'gone':
      return 'lifecycleGone'
    case 'invalid':
      return 'lifecycleInvalid'
    case 'failed':
      return 'recordFailed'
    case 'forbidden':
      return 'lifecycleForbidden'
    case 'frozen':
      return 'lifecycleFrozen'
    case 'terminated':
      return 'lifecycleTerminated'
    case 'archived':
      return 'linksArchived'
    case 'children':
      return 'lifecycleChildren'
    case 'successor':
      return 'lifecycleSuccessor'
    case 'completed':
      return 'lifecycleCompleted'
    case 'archiveBlocked':
      return 'lifecycleArchiveBlocked'
    case 'unarchiveBlocked':
      return 'lifecycleUnarchiveBlocked'
    case 'terminationBlocked':
      return 'lifecycleTerminationBlocked'
    case 'deleteBlocked':
      return 'lifecycleDeleteBlocked'
    case 'restoreBlocked':
      return 'lifecycleRestoreBlocked'
  }
}
