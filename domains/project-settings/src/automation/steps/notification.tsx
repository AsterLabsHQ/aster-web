import { useMessages } from '@aster/i18n/automation'
import { Checkbox, Description, SearchSelect } from '@aster/ui'
import { useSelectLabels } from '../../choices'
import type { StepProps, Text } from '../entry'
import { Members } from '../members'
import { MessageFields } from './message-fields'
import { partChoices } from '../part-choice'
import type { Recipient } from '../port'
import { rolesOf } from '../selectors'
import { canNotify, canNotifyAdded } from '../step-validation'

function audienceOptions(t: Text) {
  return [
    { id: 'record_assignees', name: t('notifyAssigned') },
    { id: 'creator', name: t('assignCreator') },
    { id: 'roles', name: t('notifyByRole') },
    { id: 'members', name: t('members') },
    { id: 'followers', name: t('notifyFollowers') },
    { id: 'trigger_actor', name: t('notifyActor') },
    { id: 'trigger_node_assignees', name: t('notifyNode') },
    { id: 'active_node_assignees', name: t('notifyActive') },
  ] as const
}

function Audience({ control }: { readonly control: StepProps }) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { context, value, disabled, showErrors, onChange } = control
  const { trigger } = context
  const recipients = value.recipients ?? []
  const audiences = audienceOptions(t)
  const targets = partChoices(
    audiences.filter(({ id }) => canNotify(id, context)),
    recipients.map(({ kind }) => kind),
    t('partUnavailable'),
  )
  const assigned = recipients.find(({ kind }) => kind === 'record_assignees')
  const members = recipients.find(({ kind }) => kind === 'members')
  const roles = recipients.find(({ kind }) => kind === 'roles')
  const roleIds = roles?.roleIds ?? []
  const roleChoices = partChoices(
    rolesOf(context.definition, trigger.typeId),
    roleIds,
    t('partUnavailable'),
  )

  function replace(next: Recipient) {
    onChange({
      ...value,
      recipients: recipients.map((one) =>
        one.kind === next.kind ? next : one,
      ),
    })
  }

  return (
    <>
      <SearchSelect
        multiple
        allowClear
        label={t('notifyPeople')}
        items={targets.items}
        value={targets.selected}
        labels={labels}
        placeholder={t('notifyChoose')}
        error={showErrors && !recipients.length ? t('notifyChoose') : undefined}
        disabled={disabled}
        onValueChange={(list) => {
          const next = list.flatMap(({ id }) => {
            const audience = audiences.find((one) => one.id === id)
            if (!audience) return []
            const selected = recipients.find((one) => one.kind === audience.id)
            return [selected ?? { kind: audience.id }]
          })
          onChange({ ...value, recipients: next })
        }}
      />
      <Description>
        {t(
          trigger.deadline || trigger.dwell || trigger.collection
            ? 'notifyScheduled'
            : 'notifyHint',
        )}
      </Description>
      {assigned && (canNotifyAdded(trigger) || assigned.addedOnly === true) && (
        <Checkbox
          label={t('notifyAdded')}
          checked={assigned.addedOnly === true}
          disabled={disabled}
          onCheckedChange={(addedOnly) => {
            replace({ ...assigned, addedOnly })
          }}
        />
      )}
      {members && (
        <Members
          members={context.members}
          ids={members.memberIds ?? []}
          label={t('notifyNamed')}
          limit={50}
          disabled={disabled}
          showErrors={showErrors}
          onChange={(memberIds) => {
            replace({ ...members, memberIds })
          }}
        />
      )}
      {roles && (
        <SearchSelect
          multiple
          allowClear
          label={t('notifyByRole')}
          items={roleChoices.items}
          value={roleChoices.selected}
          labels={labels}
          placeholder={t('notifyRoles')}
          error={
            roleIds.length > 50 || (showErrors && !roleIds.length)
              ? t('notifyRoles')
              : undefined
          }
          disabled={disabled}
          onValueChange={(list) => {
            replace({ ...roles, roleIds: list.map(({ id }) => id) })
          }}
        />
      )}
    </>
  )
}

export function Notify(control: StepProps) {
  const { context, value, disabled, showErrors, onChange } = control
  return (
    <>
      <Audience control={control} />
      <MessageFields
        value={value}
        context={context}
        disabled={disabled}
        showErrors={showErrors}
        onChange={onChange}
      />
    </>
  )
}
