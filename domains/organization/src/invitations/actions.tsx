import { useMessages } from '@aster/i18n/invitations'
import { ConfirmDialog, type useOpening } from '@aster/ui'
import type { Invitation, InvitationsApi } from './api'
import { useInvitationAction, type Action, type useInvitations } from './data'
import { refusalText, statusName } from './texts'

type Command = Pick<Action, 'run'> & {
  readonly name: 'inviteResend' | 'inviteWithdraw'
  readonly question: 'inviteResendQuestion' | 'inviteWithdrawQuestion'
  readonly hint: 'inviteResendHint' | 'inviteWithdrawHint'
  readonly tone: 'primary' | 'destructive'
}

export const commands: readonly Command[] = [
  {
    name: 'inviteResend',
    question: 'inviteResendQuestion',
    hint: 'inviteResendHint',
    tone: 'primary',
    run: (api, id) => api.resend(id),
  },
  {
    name: 'inviteWithdraw',
    question: 'inviteWithdrawQuestion',
    hint: 'inviteWithdrawHint',
    tone: 'destructive',
    run: (api, id) => api.withdraw(id),
  },
]

export type Question = Command & { readonly invitation: Invitation }

export function InvitationAction({
  api,
  pages,
  dialog,
}: {
  readonly api: InvitationsApi
  readonly pages: ReturnType<typeof useInvitations>
  readonly dialog: NonNullable<ReturnType<typeof useOpening<Question>>['now']>
}) {
  const t = useMessages()
  const { invitation, name, question, hint, tone } = dialog.value
  const { confirm, pending, blocked, current, changed, failure } =
    useInvitationAction(api, pages, dialog.value, dialog.onClose)
  const issue =
    changed && dialog.open && !pending
      ? current
        ? t('inviteChanged', { status: statusName(t, current) })
        : t('memberGone')
      : failure
        ? refusalText(t, failure)
        : pages.stale
          ? t('inviteStale')
          : undefined

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={t(question, { address: invitation.target })}
      description={t(hint)}
      tone={tone}
      confirmLabel={t(name)}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={blocked}
      error={issue}
      onConfirm={confirm}
    />
  )
}
