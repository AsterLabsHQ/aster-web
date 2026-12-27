import { useMessages } from '@aster/i18n/applications'
import {
  Checkbox,
  ConfirmDialog,
  Description,
  FormDialog,
  RadioGroup,
  SearchSelect,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import type { Grant } from './data/api'
import { grantInput, sameAccess } from './data/model'
import type { SaveGrant } from './data/projects'
import { failureText, type Dialog } from './feedback'
import { useWrite } from './write'

type Target = { readonly project: Choice; readonly grant: Grant }
type Props = {
  readonly grants: readonly Grant[]
  readonly save: SaveGrant
}

export function accessText(t: ReturnType<typeof useMessages>, grant: Grant) {
  if (grant.role === 'viewer') return t('appViewer')
  return t(grant.automationAssign === true ? 'appEditorAssign' : 'appEditor')
}

function conflictText(
  t: ReturnType<typeof useMessages>,
  grants: readonly Grant[],
  project: Choice | null,
  before: Grant | undefined,
) {
  if (!project) return
  const current = grants.find((grant) => grant.projectId === project.id)
  if (!sameAccess(before, current))
    return current
      ? t('appAccessChanged', { role: accessText(t, current) })
      : t('appAccessLost')
}

function roleOptions(t: ReturnType<typeof useMessages>) {
  return [
    {
      value: 'viewer',
      label: t('appViewer'),
      description: t('appViewerDetail'),
    },
    {
      value: 'editor',
      label: t('appEditor'),
      description: t('appEditorDetail'),
    },
  ] as const
}

export function GrantDialog({
  dialog,
  choices,
  grants,
  save,
}: Props & {
  readonly dialog: Dialog<Target | undefined>
  readonly choices: readonly Choice[]
}) {
  const t = useMessages()
  const { pending, error, submit, clear } = useWrite<undefined>()
  const before = dialog.value?.grant
  const [project, choose] = useState<Choice | null>(
    dialog.value?.project ?? null,
  )
  const [role, setRole] = useState<Grant['role']>(before?.role ?? 'viewer')
  const [assign, setAssign] = useState(before?.automationAssign === true)
  // The own change arrives before the dialog is gone.
  const conflict =
    dialog.open && !pending
      ? conflictText(t, grants, project, before)
      : undefined
  const vanished =
    project !== null && !choices.some(({ id }) => id === project.id)
  const issue = conflict ?? (vanished ? t('appProjectGone') : undefined)
  const available = choices.filter(
    ({ id }) => !grants.some(({ projectId }) => projectId === id),
  )
  const granting = role === 'editor' && assign
  function apply() {
    if (!project || issue !== undefined) return
    const id = project.id
    submit(() => save(id, grantInput(role, assign)), dialog.onClose)
  }
  return (
    <FormDialog
      open={dialog.open}
      onClosed={dialog.onClosed}
      onOpenChange={dialog.onClose}
      returnFocus={dialog.returnFocus}
      title={
        dialog.value
          ? t('appEditProject', { name: dialog.value.project.label })
          : t('appAddProject')
      }
      description={t('appProjectHint')}
      submitLabel={t(before ? 'composerSave' : 'membersAddSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={!project || issue !== undefined || error === 'gone'}
      error={issue ?? (error && t(failureText(error)))}
      onSubmit={apply}
    >
      {!before && (
        <SearchSelect
          label={t('project')}
          placeholder={t('appChooseProject')}
          labels={{
            search: t('appSearchProjects'),
            empty: t('gridNoMatches'),
            searching: t('gridSearching'),
            failed: t('recordFailed'),
            clear: t('gridClearSelection'),
            overflowText: (count) => t('gridMore', { count }),
            overflowLabel: (count) => t('gridMoreLabel', { count }),
          }}
          items={available}
          value={project}
          onValueChange={(value) => {
            choose(value)
            clear()
          }}
        />
      )}
      <RadioGroup<Grant['role']>
        label={t('appRole')}
        value={role}
        disabled={pending}
        options={roleOptions(t)}
        onValueChange={(value) => {
          setRole(value)
          clear()
        }}
      />
      {role === 'editor' && (
        <Checkbox
          checked={assign}
          label={t('appAssign')}
          disabled={pending}
          onCheckedChange={(next) => {
            setAssign(next)
            clear()
          }}
        />
      )}
      {before?.automationAssign === true && !granting && (
        <Description>{t('appAssignRemoved')}</Description>
      )}
      {granting && before?.automationAssign !== true && (
        <Description>{t('appAssignEnabled')}</Description>
      )}
    </FormDialog>
  )
}

export function RemoveGrant({
  dialog,
  grants,
  save,
}: Props & { readonly dialog: Dialog<Target> }) {
  const t = useMessages()
  const { pending, error, submit } = useWrite<undefined>()
  const { project, grant } = dialog.value
  const conflict =
    dialog.open && !pending
      ? conflictText(t, grants, project, grant)
      : undefined
  return (
    <ConfirmDialog
      open={dialog.open}
      onClosed={dialog.onClosed}
      onOpenChange={dialog.onClose}
      returnFocus={dialog.returnFocus}
      title={t('appRemoveQuestion', { name: project.label })}
      description={t('appRemoveWarning')}
      confirmLabel={t('panelRemoveItem')}
      cancelLabel={t('stepCancel')}
      tone="destructive"
      pending={pending ? t('memberSaving') : undefined}
      blocked={conflict !== undefined || error === 'gone'}
      error={conflict ?? (error && t(failureText(error)))}
      onConfirm={() => {
        submit(() => save(project.id), dialog.onClose)
      }}
    />
  )
}
