import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/spaces'
import { useAnswer, type Answer } from '@aster/platform'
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
import type { Member, SpaceRole } from '../data/members'
import { namesOf } from './events'

// More names than this only fill the screen.
const shownNames = 10

function sameIds(one: readonly string[], other: readonly string[]) {
  return one.length === other.length && one.every((id) => other.includes(id))
}

function DetailFields({
  detail: { type, resource, details },
  nameOf,
}: {
  readonly detail: SpaceAuditDetail
  readonly nameOf: (memberId: string) => string | undefined
}) {
  const t = useMessages()
  const locale = useLocale()
  const blank = t('historyEmpty')
  const { before, after } = details

  function change(from: string | undefined, to: string | undefined) {
    return t('spaceAuditChange', { before: from ?? blank, after: to ?? blank })
  }
  function flag(value: boolean | undefined) {
    if (value === undefined) return undefined
    return value ? t('itemsYes') : t('itemsNo')
  }
  function roleText(role: string | undefined) {
    if (role === 'admin') return t('memberAdmin')
    return role === 'member' ? t('memberPlain') : undefined
  }
  function people(ids: readonly string[] | undefined) {
    if (ids === undefined || ids.length === 0) return undefined
    const more = ids.length > shownNames
    const shown = new Intl.ListFormat(locale, {
      type: more ? 'unit' : 'conjunction',
    }).format(
      ids
        .slice(0, shownNames)
        .map((id) => nameOf(id) ?? t('spaceAuditActorUnknown')),
    )
    return more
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
        add(t('spaceAuditMember'), resource?.name ?? people([details.memberId]))
      if (details.action === 'added') {
        add(t('spaceAuditAction'), t('spaceAuditActionAdded'))
        add(t('memberRole'), roleText(details.role))
      } else if (details.action === 'removed') {
        add(t('spaceAuditAction'), t('spaceAuditActionRemoved'))
        add(t('memberRole'), roleText(details.previousRole))
      } else if (details.action === 'role_changed')
        add(
          t('memberRole'),
          change(roleText(details.previousRole), roleText(details.role)),
        )
      break
    }
    case 'space.access_policy_updated': {
      const had = before?.approverMemberIds ?? []
      const has = after?.approverMemberIds ?? []
      if (!sameIds(had, has))
        add(t('spaceAuditApprovers'), change(people(had), people(has)))
      break
    }
    case 'space.user_group_created':
      add(t('placeName'), after?.name)
      add(t('spaceAuditMembers'), people(after?.memberIds))
      if (after?.departmentIds !== undefined && after.departmentIds.length > 0)
        add(
          t('spaceAuditDepartments'),
          new Intl.NumberFormat(locale).format(after.departmentIds.length),
        )
      break
    case 'space.user_group_updated': {
      const beforeName = before?.name
      const afterName = after?.name
      add(
        t('placeName'),
        beforeName === afterName ? afterName : change(beforeName, afterName),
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
      if (!sameIds(before?.departmentIds ?? [], after?.departmentIds ?? []))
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
        <Field key={label} label={label} emptyText={blank} multiline>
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
  members,
  onLost,
}: {
  readonly api: SpaceAuditApi
  readonly spaceId: string
  readonly entry: SpaceAuditEntry
  readonly members: Answer<readonly Member<SpaceRole>[]>
  readonly onLost: () => void
}) {
  const t = useMessages()
  const answer = useAnswer({
    ...auditEventReading(api, spaceId, entry.id, onLost),
    select: (detail) => detail,
  })
  const failed = [answer, members].flatMap((one) =>
    one.state === 'failed' ? [one] : [],
  )
  if (
    failed.length === 0 &&
    (answer.state === 'loading' || members.state === 'loading')
  )
    return (
      <Inline className="items-center gap-2">
        <Spinner size="sm" label={t('placesLoading')} />
      </Inline>
    )
  if (
    answer.state !== 'ready' ||
    members.state !== 'ready' ||
    answer.value === null
  )
    return (
      <Inline className="items-center gap-2">
        <ErrorMessage>{t('spaceAuditDetailFailed')}</ErrorMessage>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            for (const one of failed) one.onRetry()
          }}
        >
          {t('drawerRetry')}
        </Button>
      </Inline>
    )
  const names = namesOf(members.value)
  return <DetailFields detail={answer.value} nameOf={(id) => names.get(id)} />
}
