import { useMessages } from '@aster/i18n/automation'
import { Checkbox, Description, RadioGroup, Select } from '@aster/ui'
import type { StepProps, Text } from '../entry'
import { Members } from '../members'
import { PartChoice } from '../part-choice'
import type { Assignees } from '../port'
import { rolesOf } from '../selectors'

function assignmentTargets(t: Text) {
  return [
    { value: 'members', label: t('members') },
    { value: 'creator', label: t('assignCreator') },
    { value: 'role', label: t('assignRole') },
  ] as const
}

function assignmentModes(t: Text) {
  return [
    { value: 'replace', label: t('assignReplace') },
    { value: 'add', label: t('assignAdd') },
  ] as const
}

export function SetAssignees({
  value,
  context,
  disabled,
  showErrors,
  onChange,
}: StepProps) {
  const t = useMessages()
  const { assignees } = value
  if (!assignees) return null
  const targets = assignmentTargets(t)
  const { kind, mode, roleId, memberIds, onlyIfUnassigned } = assignees
  function change(next: Assignees) {
    onChange({ ...value, assignees: next })
  }
  return (
    <>
      {context.executor?.automationAssign !== true && (
        <Description>{t('assignGrant')}</Description>
      )}
      <Select
        label={t('assignTo')}
        options={targets}
        value={kind}
        disabled={disabled}
        onValueChange={(next) => {
          const target = targets.find((option) => option.value === next)
          if (!target || target.value === kind) return
          change({
            kind: target.value,
            mode,
            ...(onlyIfUnassigned !== undefined && { onlyIfUnassigned }),
          })
        }}
      />
      {kind === 'members' && (
        <Members
          members={context.members.filter((member) => member.kind === 'human')}
          ids={memberIds ?? []}
          limit={10}
          label={t('assignMembers')}
          disabled={disabled}
          showErrors={showErrors}
          onChange={(ids) => {
            change({ ...assignees, memberIds: ids })
          }}
        />
      )}
      {kind === 'role' && (
        <PartChoice
          label={t('assignRoleName')}
          parts={rolesOf(context.definition, context.trigger.typeId)}
          value={roleId}
          disabled={disabled}
          showErrors={showErrors}
          prompt={t('assignRoleChoose')}
          onChange={(id) => {
            change({ ...assignees, roleId: id })
          }}
        />
      )}
      <RadioGroup<Assignees['mode']>
        label={t('assignMode')}
        value={mode}
        disabled={disabled}
        options={assignmentModes(t)}
        onValueChange={(next) => {
          change({ ...assignees, mode: next })
        }}
      />
      <Checkbox
        label={t('assignOnlyIf')}
        checked={onlyIfUnassigned === true}
        disabled={disabled}
        onCheckedChange={(next) => {
          change({ ...assignees, onlyIfUnassigned: next })
        }}
      />
    </>
  )
}
