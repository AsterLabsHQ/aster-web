import { useLocale, useMessages } from '@aster/i18n'
import { useAnswer } from '@aster/platform'
import {
  Button,
  Description,
  ErrorMessage,
  Field,
  FieldList,
  Inline,
  Spinner,
} from '@aster/ui'
import {
  auditEventReading,
  type SpaceAuditApi,
  type SpaceAuditDetail,
  type SpaceAuditEntry,
} from '../data/audit'
import type { SpaceRole } from '../data/members'

// More names than this only fill the screen.
const shownNames = 10

function DetailFields({
  detail: { type, details },
  nameOf,
}: {
  readonly detail: SpaceAuditDetail
  readonly nameOf: (memberId: string) => string | undefined
}) {
  const t = useMessages()
  const names = new Intl.ListFormat(useLocale())
  const blank = t('gridBlank')
  const { before, after } = details

  function change(from: string | undefined, to: string | undefined) {
    return t('spaceAuditChange', { before: from ?? blank, after: to ?? blank })
  }
  function flag(value: boolean | undefined) {
    if (value === undefined) return undefined
    return value ? t('itemsYes') : t('itemsNo')
  }
  function roleText(role: SpaceRole | '' | undefined) {
    if (role === undefined || role === '') return undefined
    return role === 'admin' ? t('memberAdmin') : t('memberPlain')
  }
  function people(ids: readonly string[] | undefined) {
    if (ids === undefined || ids.length === 0) return undefined
    const shown = names.format(
      ids
        .slice(0, shownNames)
        .map((id) => nameOf(id) ?? t('spaceAuditActorUnknown')),
    )
    return ids.length > shownNames
      ? t('spaceAuditPeopleMore', {
          names: shown,
          count: ids.length - shownNames,
        })
      : shown
  }

  const rows: { readonly label: string; readonly value: string }[] = []
  function add(label: string, value: string | undefined) {
    if (value !== undefined) rows.push({ label, value })
  }

  switch (type) {
    case 'space.settings_updated': {
      const changed = details.changedFields ?? []
      if (changed.includes('name'))
        add(t('placeName'), change(before?.name, after?.name))
      if (changed.includes('iconKey'))
        add(t('settingsIcon'), t('spaceAuditChanged'))
      if (changed.includes('baseTimeZone'))
        add(
          t('settingsTimeZone'),
          change(before?.baseTimeZone, after?.baseTimeZone),
        )
      if (changed.includes('showLateNodes'))
        add(
          t('settingsShowLateNodes'),
          change(flag(before?.showLateNodes), flag(after?.showLateNodes)),
        )
      break
    }
    case 'space.membership_updated': {
      if (details.memberId !== undefined)
        add(t('spaceAuditMember'), people([details.memberId]))
      switch (details.action) {
        case 'added':
          add(t('spaceAuditAction'), t('spaceAuditActionAdded'))
          add(t('memberRole'), roleText(details.role))
          break
        case 'removed':
          add(t('spaceAuditAction'), t('spaceAuditActionRemoved'))
          add(t('memberRole'), roleText(details.previousRole))
          break
        case 'role_changed':
          add(
            t('memberRole'),
            change(roleText(details.previousRole), roleText(details.role)),
          )
          break
        case undefined:
          break
      }
      break
    }
    case 'space.access_policy_updated':
      add(
        t('spaceAuditApprovers'),
        change(
          people(before?.approverMemberIds),
          people(after?.approverMemberIds),
        ),
      )
      break
    case 'space.user_group_created':
      add(t('placeName'), after?.name)
      add(t('spaceAuditMembers'), people(after?.memberIds))
      break
    case 'space.user_group_updated': {
      add(
        t('placeName'),
        before?.name === after?.name
          ? after?.name
          : change(before?.name, after?.name),
      )
      const had = before?.memberIds ?? []
      const has = after?.memberIds ?? []
      add(
        t('spaceAuditActionAdded'),
        people(has.filter((id) => !had.includes(id))),
      )
      add(
        t('spaceAuditActionRemoved'),
        people(had.filter((id) => !has.includes(id))),
      )
      const departments = after?.departmentIds ?? []
      const earlier = before?.departmentIds ?? []
      if (
        departments.length !== earlier.length ||
        departments.some((id) => !earlier.includes(id))
      )
        add(t('spaceAuditDepartments'), t('spaceAuditChanged'))
      if (before?.active !== after?.active)
        add(
          t('spaceAuditGroupActive'),
          change(flag(before?.active), flag(after?.active)),
        )
      break
    }
    case 'space.access_request_decided':
      if (details.status === 'approved')
        add(t('spaceAuditDecision'), t('spaceAuditApproved'))
      else if (details.status === 'rejected')
        add(t('spaceAuditDecision'), t('spaceAuditRejected'))
      break
  }

  if (rows.length === 0)
    return <Description>{t('spaceAuditNoDetails')}</Description>

  return (
    <FieldList>
      {rows.map(({ label, value }) => (
        <Field key={label} label={label} emptyText={blank}>
          {value}
        </Field>
      ))}
    </FieldList>
  )
}

export function AuditEventDetail({
  api,
  spaceId,
  entry,
  nameOf,
}: {
  readonly api: SpaceAuditApi
  readonly spaceId: string
  readonly entry: SpaceAuditEntry
  readonly nameOf: (memberId: string) => string | undefined
}) {
  const t = useMessages()
  const answer = useAnswer({
    ...auditEventReading(api, spaceId, entry.id),
    select: (detail) => detail,
  })
  if (answer.state === 'loading')
    return (
      <Inline className="items-center gap-2">
        <Spinner size="sm" label={t('placesLoading')} />
      </Inline>
    )
  if (answer.state === 'failed')
    return (
      <Inline className="items-center gap-2">
        <ErrorMessage>{t('spaceAuditDetailFailed')}</ErrorMessage>
        <Button size="sm" variant="ghost" onClick={answer.onRetry}>
          {t('drawerRetry')}
        </Button>
      </Inline>
    )
  return <DetailFields detail={answer.value} nameOf={nameOf} />
}
