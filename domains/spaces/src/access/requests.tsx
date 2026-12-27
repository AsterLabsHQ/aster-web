import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/space-settings'
import {
  Avatar,
  Block,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorMessage,
  FormGroup,
  FormValue,
  LoadMore,
  type ConfirmDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type {
  Access,
  AccessRequest,
  Decision,
  RequestedRole,
} from '../data/access'
import { useReview, useDecision } from './use-review'
import { roleText } from '../members/texts'
import { confirmDecision, options } from './model'
import { RoleChoice } from './role'

type Props = { readonly access: Access; readonly managed: boolean }
type Question = Pick<ConfirmDialogProps, 'returnFocus'> & {
  readonly row: AccessRequest
  readonly choice: Decision
  readonly answer?: boolean
}

function ReviewRow({
  access,
  managed,
  row,
  date,
  review,
}: Props & {
  readonly row: AccessRequest
  readonly date: string
  readonly review: ReturnType<typeof useReview>['review']
}) {
  const t = useMessages()
  const [role, setRole] = useState<RequestedRole>(row.requestedRole ?? 'viewer')
  const [question, setQuestion] = useState<Question>()
  const { decide, busy, error } = useDecision(access, row.id, review)
  const name = row.applicantName
  const requested = roleText(
    t,
    access.kind,
    row.requestedRole ?? 'member',
  ).label
  function choose(
    choice: Decision,
    returnFocus: ConfirmDialogProps['returnFocus'],
  ) {
    if (confirmDecision(managed, choice))
      setQuestion({ row, choice, returnFocus })
    else decide(row, choice)
  }
  const rejecting = question?.choice.decision === 'reject'
  return (
    <FormGroup
      label={name}
      error={
        error !== undefined
          ? t(error === 'inactive' ? 'accessInactive' : 'recordFailed')
          : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Avatar name={name} memberId={row.applicantMemberId} decorative />
        {t('accessRequested', { role: requested, date })}
      </div>
      <FormValue label={t('accessReason')} emptyText={t('accessNoReason')}>
        {row.reason || undefined}
      </FormValue>
      {options(access.kind).chooseRole && (
        <RoleChoice grant value={role} onChange={setRole} busy={busy} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={busy}
          keepsFocus
          onClick={({ currentTarget }) => {
            choose({ decision: 'approve', role }, { current: currentTarget })
          }}
        >
          {t('accessApprove')}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          keepsFocus
          onClick={({ currentTarget }) => {
            choose({ decision: 'reject' }, { current: currentTarget })
          }}
        >
          {t('accessReject')}
        </Button>
      </div>
      {question && (
        <ConfirmDialog
          open={question.answer === undefined}
          returnFocus={question.returnFocus}
          title={t(rejecting ? 'accessRejectTitle' : 'accessApproveTitle', {
            name,
          })}
          description={
            rejecting
              ? t('accessRejectDetail')
              : t('accessApproveDetail', {
                  role: roleText(
                    t,
                    access.kind,
                    row.requestedRole !== undefined ? role : 'member',
                  ).label,
                })
          }
          confirmLabel={t(rejecting ? 'accessReject' : 'accessApprove')}
          cancelLabel={t('stepCancel')}
          onOpenChange={() => {
            setQuestion({ ...question, answer: false })
          }}
          onConfirm={() => {
            setQuestion({ ...question, answer: true })
          }}
          onClosed={() => {
            setQuestion(undefined)
            if (question.answer === true) decide(question.row, question.choice)
          }}
        />
      )}
    </FormGroup>
  )
}

export function Requests({ access, managed }: Props) {
  const t = useMessages()
  const [today] = useState(currentDay)
  const when = useMomentTexts(today)
  function requestedAt(row: AccessRequest) {
    return when(new Date(row.createdAt)).full
  }
  const {
    hidden,
    loading,
    failed,
    rows,
    more,
    refresh,
    focus,
    notice,
    review,
  } = useReview(access)
  if (hidden || loading) return null
  if (failed)
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('accessLoadFailed')}
        action={{ label: t('drawerRetry'), onClick: refresh }}
      />
    )
  const count = rows.length
  // Nobody asks, and nothing was decided here. After a decision the card stays and holds the focus.
  if (count === 0 && !more && notice === undefined && focus === undefined)
    return null
  return (
    <div>
      <Block
        title={t('accessRequests')}
        description={t(more ? 'accessShown' : 'accessCount', { count })}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={refresh}
            focusRequest={focus}
          >
            {t('accessRefresh')}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {notice !== undefined && (
            <ErrorMessage>
              {t(notice === 'taken' ? 'accessTaken' : 'accessChanged')}
            </ErrorMessage>
          )}
          {rows.map((row) => (
            <ReviewRow
              key={row.id}
              row={row}
              access={access}
              managed={managed}
              date={requestedAt(row)}
              review={review}
            />
          ))}
          <LoadMore
            more={more}
            labels={{
              load: t('inboxMore'),
              failed: t('inboxMoreFailed'),
              all: t('inboxMoreAll'),
            }}
          />
        </div>
      </Block>
    </div>
  )
}
