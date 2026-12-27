import type { Message } from '@aster/i18n/work-items'
import type { Part } from '../part'
import { defer } from '@aster/platform'
import type { CommandDialogProps } from './commands'
import type { IconName } from '@aster/ui/icons'
import type {
  LifecycleApi,
  LifecycleRefusal,
  RecordDetail,
  RecordPlace,
  TerminationReason,
} from './api'

type Right = RecordDetail['lifecycleActions'][number]
type OwnDialog<Kind extends string> = Look & {
  readonly kind: Kind
  readonly ask: 'dialog'
  readonly dialog: Part<CommandDialogProps>
  readonly allowed: (
    rights: RecordDetail['lifecycleActions'],
    canCreate: boolean,
  ) => boolean
}
export type ActionInput = { readonly note?: string; readonly reasonId?: string }

type Look = {
  readonly icon: IconName
  readonly tone: 'default' | 'destructive'
  readonly text: Message
  readonly order: number
}

type Target = { api: LifecycleApi; place: RecordPlace }
type Write = Target & ActionInput & { revision: string }

type Command<Kind extends Right & keyof LifecycleApi> = Look & {
  readonly kind: Kind
  readonly ask: Kind extends 'delete'
    ? 'confirmation'
    : 'nothing' | 'note' | 'reason'
  readonly tone: Kind extends 'delete' ? 'destructive' : 'default'
  readonly ends?: 'freeze' | 'termination'
  readonly call: (request: Write) => ReturnType<LifecycleApi[Kind]>
}
type Copy = Look & {
  readonly kind: 'copy'
  readonly ask: 'nothing'
  readonly call: (request: {
    api: LifecycleApi
    href: string
  }) => Promise<boolean>
}

type Entries = Registry & Omit<typeof lifecycle, keyof Registry>
export type MenuAction = Entries[Exclude<
  keyof Entries,
  'follow' | 'unfollow' | 'recover'
>]
export type StateCommand = Registry[Right & keyof LifecycleApi]

type Registry = {
  readonly [Kind in Right]: Kind extends keyof LifecycleApi
    ? Command<Kind>
    : OwnDialog<Kind>
} & {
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
export const lifecycle = {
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
  duplicate: {
    kind: 'duplicate',
    icon: 'Copy',
    tone: 'default',
    text: 'duplicateTitle',
    order: 2,
    ask: 'dialog',
    allowed: (_rights, canCreate) => canCreate,
    dialog: defer(async () => (await import('../copy/dialog')).CopyDialog),
  },
  changeType: {
    kind: 'changeType',
    icon: 'Shapes',
    tone: 'default',
    text: 'changeTypeTitle',
    order: 3,
    ask: 'dialog',
    allowed: (rights) => rights.includes('changeType'),
    dialog: defer(
      async () => (await import('../change-type/dialog')).ChangeTypeDialog,
    ),
  },
  move: {
    kind: 'move',
    icon: 'ArrowRight',
    tone: 'default',
    text: 'moveTitle',
    order: 4,
    ask: 'dialog',
    allowed: (rights) => rights.includes('archive'),
    dialog: defer(async () => (await import('../move/dialog')).MoveDialog),
  },
  freeze: {
    kind: 'freeze',
    icon: 'Pause',
    tone: 'default',
    text: 'itemFreeze',
    order: 4,
    ask: 'note',
    call: ({ api, place, revision, note }) =>
      api.freeze(place, { revision, ...(note !== undefined && { note }) }),
  },
  unfreeze: {
    kind: 'unfreeze',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'itemUnfreeze',
    order: 4,
    ask: 'nothing',
    ends: 'freeze',
    call: ({ api, place, revision }) => api.unfreeze(place, { revision }),
  },
  terminate: {
    kind: 'terminate',
    icon: 'Ban',
    tone: 'default',
    text: 'itemTerminate',
    order: 5,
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
    order: 5,
    ask: 'nothing',
    ends: 'termination',
    call: ({ api, place, revision }) => api.resume(place, { revision }),
  },
  archive: {
    kind: 'archive',
    icon: 'Archive',
    tone: 'default',
    text: 'itemArchive',
    order: 6,
    ask: 'nothing',
    call: ({ api, place, revision }) => api.archive(place, { revision }),
  },
  unarchive: {
    kind: 'unarchive',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'itemUnarchive',
    order: 6,
    ask: 'nothing',
    call: ({ api, place, revision }) => api.unarchive(place, { revision }),
  },
  delete: {
    kind: 'delete',
    icon: 'Trash',
    tone: 'destructive',
    text: 'recycleMove',
    order: 7,
    ask: 'confirmation',
    call: ({ api, place, revision }) => api.delete(place, revision),
  },
  recover: {
    kind: 'recover',
    icon: 'RefreshCw',
    tone: 'default',
    text: 'recycleUndo',
    order: 8,
    ask: 'nothing',
    call: ({ api, place, revision }) => api.recover(place, revision),
  },
} as const satisfies Registry &
  Record<string, Registry[keyof Registry] | OwnDialog<string>>

const menu = Object.values<Entries[keyof Entries]>(lifecycle)
  .filter(
    (action): action is MenuAction =>
      action.kind !== 'follow' &&
      action.kind !== 'unfollow' &&
      action.kind !== 'recover',
  )
  .sort((a, b) => a.order - b.order)

export function actionsFor(
  rights: RecordDetail['lifecycleActions'],
  canCreate: boolean,
  moved = false,
): MenuAction[] {
  return menu.filter((action) =>
    action.ask === 'dialog'
      ? action.allowed(rights, canCreate)
      : action.kind === 'copy' ||
        (rights.includes(action.kind) && !(moved && action.kind === 'resume')),
  )
}

export function availableReasons(reasons: readonly TerminationReason[]) {
  return reasons.filter(({ disabled }) => disabled !== true)
}

export function lifecycleMessage(reason: LifecycleRefusal): Message {
  switch (reason) {
    case 'moved':
      return 'moveAlready'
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
