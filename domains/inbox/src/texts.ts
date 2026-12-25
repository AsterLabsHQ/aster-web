import { useMomentTexts, type currentDay } from '@aster/i18n'
import { useMessages } from '@aster/i18n/inbox'
import type { Notification } from './api'

// `undefined`: this person does not see it, or nobody knows yet.
export type Names = {
  readonly project: (projectId: string) => string | undefined
  readonly space: (spaceId: string) => string | undefined
}

// The texts of a message in the inbox.
export function useNoticeTexts(
  names: Names,
  today: ReturnType<typeof currentDay>,
) {
  const t = useMessages()
  const momentOf = useMomentTexts(today)
  function accessTitle(
    {
      spaceId,
      status,
      triggerActor,
    }: Extract<Notification, { spaceId: string }>,
    asked: boolean,
  ) {
    const space = names.space(spaceId) ?? t('inboxSpace')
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
      case 'superseded':
        return t('inboxSuperseded', { space })
    }
  }
  function titleOf(one: Notification) {
    switch (one.kind) {
      case 'space_access_review':
        return accessTitle(one, true)
      case 'space_access_result':
        return accessTitle(one, false)
      case 'agent_question':
        return t('inboxAgentAsks')
      case 'agent_completed':
        return t('inboxAgentDone')
      case 'agent_failed':
        return t('inboxAgentFailed')
      case 'node_consent_revoked':
        return t('inboxConsent')
      case 'automation_work_item':
      case 'followed_work_item':
      case 'comment_mention':
      case 'metric_digest':
      case 'review_issue':
      case 'record_import_completed':
      case 'work_item_assigned':
      case 'work_item_node_assigned':
      case 'work_item_due':
        return one.content.title
    }
  }
  return (one: Notification) => {
    const {
      paragraphs = [],
      fields = [],
      link,
    } = 'content' in one ? one.content : {}
    const { projectId, triggerActor, mergeCount } = one
    return {
      title: titleOf(one),
      moment: momentOf(new Date(one.latestAt)),
      details: joined([
        ...paragraphs,
        ...fields.map((field) => t('inboxField', field)),
      ]),
      // Who did it, where, and what became of the item.
      origin: joined([
        'spaceId' in one ? undefined : triggerActor?.name,
        projectId === undefined ? undefined : names.project(projectId),
        mergeCount > 1
          ? t('inboxMerged', { events: String(mergeCount) })
          : undefined,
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
