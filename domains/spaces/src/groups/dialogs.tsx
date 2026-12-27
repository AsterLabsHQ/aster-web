import { useMessages } from '@aster/i18n/space-settings'
import type { Answer } from '@aster/platform'
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Description,
  EmptyState,
  FormDialog,
  FormSkeleton,
  Input,
  Stack,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Directory, SpaceGroupsApi } from './api'
import { useMembers, useUsage } from './data'
import { groupProblem } from './form'
import { Departments, People } from './pickers'
import { Usage } from './usage'
import { useGrantEditor, useGroupEditor } from './use-editor'

type DialogProps = Pick<
  FormDialogProps,
  'open' | 'returnFocus' | 'onClosed'
> & {
  readonly api: SpaceGroupsApi
  readonly onClose: () => void
}
type Messages = ReturnType<typeof useMessages>
type Problem = NonNullable<
  ReturnType<typeof useGroupEditor>['failure']
>['reason']

function formError(t: Messages, reason: Problem | undefined, system = false) {
  switch (reason) {
    case 'forbidden':
      return t('groupsAdminOnly')
    case 'gone':
      return t('groupGone')
    case 'invalid':
      return t('recordInvalid')
    case 'failed':
      return t('groupSaveFailed')
    case 'lastAdmin':
      return t('groupLastAdmin')
    case 'stale':
      return t(system ? 'groupGrantsStale' : 'groupStale')
    case 'reload':
      return t('groupReloadFailed')
    case 'departments':
      return system ? t('groupInvalidDepartments') : undefined
    // These stand beside their field.
    case 'members':
    case 'duplicate':
    case 'required':
    case 'name':
    case undefined:
      return undefined
  }
}

function nameError(t: Messages, reason: Problem | undefined) {
  switch (reason) {
    case 'duplicate':
      return t('groupDuplicate')
    case 'required':
      return t('placeNameRequired')
    case 'name':
      return t('groupInvalidName')
    case 'departments':
    case 'failed':
    case 'forbidden':
    case 'gone':
    case 'invalid':
    case 'lastAdmin':
    case 'members':
    case 'reload':
    case 'stale':
    case undefined:
      return undefined
  }
}

function Waiting({ answer }: { readonly answer: Answer<unknown> }) {
  const t = useMessages()
  return answer.state === 'failed' ? (
    <EmptyState
      icon="CircleAlert"
      alert
      title={t('groupLoadFailed')}
      action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
    />
  ) : (
    <FormSkeleton label={t('placesLoading')} />
  )
}

function Reload({ onRetry }: { readonly onRetry: () => Promise<void> }) {
  const t = useMessages()
  return (
    <Button
      variant="secondary"
      onClick={() => {
        void onRetry()
      }}
    >
      {t('drawerRetry')}
    </Button>
  )
}

export function GrantDialog({
  api,
  directory,
  open,
  returnFocus,
  onClosed,
  onClose,
}: DialogProps & { readonly directory: Directory }) {
  const t = useMessages()
  const editor = useGrantEditor(api, directory, onClose)
  const { draft, pending, change, failure } = editor
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('groupEditDepartments')}
      description={t('groupGrantHint')}
      cancelLabel={t('stepCancel')}
      submitLabel={t('composerSave')}
      blocked={editor.blocked}
      pending={pending ? t('memberSaving') : undefined}
      error={formError(t, failure?.reason, true)}
      onSubmit={() => {
        if (!draft) return
        if (draft.admin.length > 1000 || draft.member.length > 1000)
          editor.reject('departments')
        else void editor.save()
      }}
    >
      {draft ? (
        <>
          <Departments
            api={api}
            label={t('groupAdmins')}
            value={draft.admin}
            onChange={(admin) => {
              change({ admin })
            }}
            disabled={pending}
            focusRequest={editor.initialFocus}
            error={
              draft.admin.length > 1000
                ? t('groupInvalidDepartments')
                : undefined
            }
          />
          <Departments
            api={api}
            label={t('members')}
            value={draft.member}
            onChange={(member) => {
              change({ member })
            }}
            disabled={pending}
            error={
              draft.member.length > 1000
                ? t('groupInvalidDepartments')
                : undefined
            }
          />
          {failure?.reason === 'reload' && !pending && (
            <Reload onRetry={editor.reload} />
          )}
        </>
      ) : (
        <Waiting answer={editor.answer} />
      )}
    </FormDialog>
  )
}

export function GroupDialog({
  api,
  id,
  open,
  returnFocus,
  onClosed,
  onClose,
  onSaved,
}: DialogProps & {
  readonly id: string | undefined
  readonly onSaved: () => void
}) {
  const t = useMessages()
  const editor = useGroupEditor(api, id, onSaved)
  const { base, draft, pending, change, failure } = editor
  const people = useMembers(api)
  const [asking, setAsking] = useState(false)
  const turningOff =
    base?.active === true && draft?.active === false ? base.source : undefined
  const usage = useUsage(api, pending ? undefined : turningOff)
  const nameProblem = nameError(t, failure?.reason)
  const blocked =
    editor.blocked ||
    people.state !== 'ready' ||
    (turningOff !== undefined && usage.state !== 'ready')

  function submit() {
    if (!draft || blocked || asking) return
    const problem = groupProblem(draft)
    if (problem) editor.reject(problem)
    else if (turningOff) setAsking(true)
    else void editor.save()
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t(id === undefined ? 'groupNew' : 'groupEdit')}
      description={t(id === undefined ? 'groupNewHint' : 'groupEditHint')}
      cancelLabel={t('stepCancel')}
      submitLabel={t(id === undefined ? 'groupCreate' : 'composerSave')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={blocked}
      error={formError(t, failure?.reason)}
      onSubmit={submit}
    >
      {draft ? (
        <>
          <Input
            label={t('placeName')}
            value={draft.name}
            onChange={(name) => {
              change({ name })
            }}
            error={nameProblem}
            focusRequest={
              nameProblem !== undefined ? failure : editor.initialFocus
            }
          />
          {people.state === 'ready' ? (
            <People
              people={people.value}
              ids={draft.memberIds}
              onChange={(memberIds) => {
                change({ memberIds })
              }}
              disabled={pending}
              error={
                failure?.reason === 'members'
                  ? t('groupInvalidMembers')
                  : undefined
              }
              focusRequest={failure?.reason === 'members' ? failure : undefined}
            />
          ) : (
            <Waiting answer={people} />
          )}
          <Departments
            api={api}
            label={t('groupDepartments')}
            value={draft.departments}
            onChange={(departments) => {
              change({ departments })
            }}
            disabled={pending}
            error={
              failure?.reason === 'departments'
                ? t('groupInvalidDepartments')
                : undefined
            }
            focusRequest={
              failure?.reason === 'departments' ? failure : undefined
            }
          />
          {draft.source && (
            <Stack className="gap-1">
              <Checkbox
                label={t('groupActive')}
                checked={draft.active}
                disabled={pending}
                onCheckedChange={(active) => {
                  change({ active })
                }}
              />
              <Description>{t('groupActiveHint')}</Description>
            </Stack>
          )}
          {turningOff && (
            <>
              {!pending && <Usage answer={usage} />}
              <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={t('groupDeactivateTitle', { name: draft.name.trim() })}
                description={t('groupDeactivateHint')}
                confirmLabel={t('groupDeactivate')}
                cancelLabel={t('stepCancel')}
                blocked={blocked || pending}
                onConfirm={() => {
                  setAsking(false)
                  void editor.save()
                }}
              />
            </>
          )}
          {failure?.reason === 'reload' && !pending && (
            <Reload onRetry={editor.reload} />
          )}
        </>
      ) : (
        <Waiting answer={editor.answer} />
      )}
    </FormDialog>
  )
}
