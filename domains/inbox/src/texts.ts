import type { Locale, useMomentTexts } from '@aster/i18n'
import type { useMessages } from '@aster/i18n/inbox'
import {
  Bookmark,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  Clock,
  ListTodo,
  Reply,
  SquareCheck,
  Table,
  User,
  Zap,
} from '@aster/ui/icons'
import type { Notification } from './api'

// `undefined`: this person does not see it, or nobody knows yet.
export type Names = {
  readonly project: (projectId: string) => string | undefined
  readonly space: (spaceId: string) => string | undefined
}

type Say = ReturnType<typeof useMessages>
export type NoticeIcon = typeof User | 'agent'
export type AccessDestination =
  | { readonly spaceId: string; readonly review: boolean }
  | { readonly projectId: string; readonly review: boolean }
type Heading = {
  destination?: AccessDestination
  icon: NoticeIcon
  title: string
  detail?: string | undefined
}

function followed(
  t: Say,
  { eventType, content }: Extract<Notification, { kind: 'followed_work_item' }>,
  item: string,
) {
  const change = content.statusChange
  switch (eventType) {
    case 'work_item.status_changed':
      return change
        ? t('inboxMoved', {
            item,
            from: change.previousStatusName ?? change.previousStatus,
            to: change.statusName ?? change.status,
          })
        : t('inboxStatus', { item })
    case 'work_item.workflow_migrated':
      return t('inboxWorkflow', { item })
    case 'work_item.node_completed':
      return t('inboxStepDone', { item })
    case 'work_item.node_returned':
      return t('inboxStepReturned', { item })
    case 'work_item.assignees_changed':
      return t('inboxAssignees', { item })
    case 'work_item.node_assignees_changed':
      return t('inboxStepAssignees', { item })
    case 'work_item.roles_changed':
      return t('inboxRoles', { item })
    case 'work_item.comment_created':
      return t('inboxComment', { item })
    case 'work_item.archived':
      return t('inboxItemArchived', { item })
    case 'work_item.restored':
      return t('inboxRestored', { item })
    case 'work_item.deleted':
      return t('inboxItemDeleted', { item })
    case 'work_item.recovered':
      return t('inboxRecovered', { item })
    case 'work_item.type_changed':
      return t('inboxType', { item })
    case 'work_item.terminated':
      return t('inboxTerminated', { item })
    case 'work_item.resumed':
      return t('inboxResumed', { item })
    case 'work_item.frozen':
      return t('inboxFrozen', { item })
    case 'work_item.unfrozen':
      return t('inboxUnfrozen', { item })
    default:
      return content.title
  }
}

function imported(
  t: Say,
  {
    status,
    content,
  }: Extract<Notification, { kind: 'record_import_completed' }>,
): Heading {
  const result = content.importResult
  const title =
    status === 'succeeded'
      ? t('inboxImportDone')
      : status === 'partially_succeeded'
        ? t('inboxImportPartial')
        : status === 'failed'
          ? t('inboxImportFailed')
          : status === 'canceled'
            ? t('inboxImportCanceled')
            : undefined
  if (!result || title === undefined)
    return { icon: Table, title: content.title }
  return {
    icon: Table,
    title:
      result.fileName === undefined
        ? title
        : t('inboxImportFile', { title, file: result.fileName }),
    detail: t('inboxImportRows', {
      count: result.totalRows,
      created: result.createdRows,
      failed: result.failedRows,
      skipped: result.skippedRows,
    }),
  }
}

export function noticeTexts(
  t: Say,
  names: Names,
  locale: Locale,
  momentOf: ReturnType<typeof useMomentTexts>,
) {
  // Keep the space's calendar day even for someone reading west of UTC.
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })
  function accessTitle(
    { status, triggerActor }: Extract<Notification, { status: string }>,
    space: string,
    asked: boolean,
  ) {
    const name = triggerActor?.name
    if (asked)
      return name === undefined
        ? t('inboxAsksUnknown', { space })
        : t('inboxAsks', { name, space })
    switch (status) {
      case 'approved':
        return t('inboxApproved', { space })
      case 'rejected':
        return t('inboxRejected', { space })
      case 'pending':
        return t('inboxPending', { space })
      case 'superseded':
        return t('inboxSuperseded', { space })
      default:
        return t('inboxAccessChanged', { space })
    }
  }
  // The mark and the sentence of each kind live together.
  function heading(one: Notification): Heading {
    const content = 'content' in one ? one.content : undefined
    const { workItem, node, due } = content ?? {}
    const item =
      workItem &&
      (workItem.displayCode === undefined
        ? workItem.title
        : workItem.displayCode + ' ' + workItem.title)
    switch (one.kind) {
      case 'space_access_review':
      case 'space_access_result': {
        const space = names.space(one.spaceId) ?? t('inboxSpace')
        const asked = one.kind === 'space_access_review'
        return {
          icon: User,
          title: accessTitle(one, space, asked),
          destination: { spaceId: one.spaceId, review: asked },
        }
      }
      case 'project_access_review':
      case 'project_access_result': {
        const project = names.project(one.projectId) ?? t('inboxProject')
        const asked = one.kind === 'project_access_review'
        return {
          icon: User,
          title: accessTitle(one, project, asked),
          destination: { projectId: one.projectId, review: asked },
        }
      }
      case 'agent_question':
        return { icon: 'agent', title: t('inboxAgentAsks'), detail: item }
      case 'agent_completed':
        return { icon: 'agent', title: t('inboxAgentDone'), detail: item }
      case 'agent_failed':
        return { icon: 'agent', title: t('inboxAgentFailed'), detail: item }
      case 'node_consent_revoked':
        return { icon: CircleCheck, title: t('inboxConsent') }
      case 'automation_work_item':
        return { icon: Zap, title: one.content.title }
      case 'metric_digest':
        return { icon: ChartColumn, title: one.content.title }
      case 'record_import_completed':
        return imported(t, one)
      case 'followed_work_item':
        return {
          icon: Bookmark,
          title:
            item === undefined ? one.content.title : followed(t, one, item),
        }
      case 'comment_mention':
        return {
          icon: Bookmark,
          title:
            item === undefined
              ? one.content.title
              : one.triggerActor?.name === undefined
                ? t('inboxMentionUnknown', { item })
                : t('inboxMention', { item, name: one.triggerActor.name }),
        }
      case 'comment_reply':
        return {
          icon: Reply,
          title:
            item === undefined
              ? one.content.title
              : one.triggerActor?.name === undefined
                ? t('inboxReplyUnknown', { item })
                : t('inboxReply', { item, name: one.triggerActor.name }),
        }
      case 'review_issue':
        return {
          icon: CircleAlert,
          title:
            item === undefined ? one.content.title : t('inboxIssue', { item }),
        }
      case 'work_item_assigned':
        return {
          icon: SquareCheck,
          title:
            item === undefined
              ? one.content.title
              : t('inboxAssigned', { item }),
        }
      case 'work_item_node_assigned':
        return {
          icon: ListTodo,
          title:
            item === undefined
              ? one.content.title
              : node?.nodeName === undefined
                ? t('inboxStepAssigned', { item })
                : t('inboxNamedStepAssigned', { item, node: node.nodeName }),
        }
      case 'work_item_due': {
        if (item !== undefined && due) {
          const values = {
            item: !node
              ? t('inboxDueItem', { item })
              : node.nodeName === undefined
                ? t('inboxUnnamedStep', { item })
                : t('inboxStep', { item, node: node.nodeName }),
            date: date.format(new Date(due.dueDate)),
          }
          if (due.phase === 'due_soon')
            return { icon: Clock, title: t('inboxDueSoon', values) }
          if (due.phase === 'overdue')
            return { icon: Clock, title: t('inboxOverdue', values) }
        }
        return { icon: Clock, title: one.content.title }
      }
    }
  }
  return (one: Notification) => {
    const {
      paragraphs = [],
      fields = [],
      link,
    } = 'content' in one ? one.content : {}
    const { projectId, triggerActor, mergeCount } = one
    const { icon, title, detail, destination } = heading(one)
    // The title of a request for access already names the person and the place.
    const access = 'status' in one && !('content' in one)
    return {
      title,
      icon,
      destination,
      moment: momentOf(new Date(one.latestAt)),
      details: joined([
        detail,
        ...paragraphs,
        ...fields.map((field) => t('inboxField', field)),
      ]),
      // Who did it, where, and what became of the item.
      origin: joined([
        access ? undefined : triggerActor?.name,
        access || projectId === undefined
          ? undefined
          : names.project(projectId),
        mergeCount > 1 ? t('inboxMerged', { count: mergeCount }) : undefined,
        link?.archived === true ? t('inboxArchived') : undefined,
        link?.recycleBin === true ? t('inboxDeleted') : undefined,
      ]),
    }
  }
}

function joined(parts: readonly (string | undefined)[]) {
  const said = parts.filter((part) => part !== undefined && part !== '')
  return said.length === 0 ? undefined : said.join(' · ')
}
