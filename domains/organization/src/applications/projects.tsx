import { useMessages } from '@aster/i18n/applications'
import {
  ActionList,
  Button,
  Description,
  ErrorMessage,
  FormDialog,
  Inline,
  Spinner,
  useOpening,
  type ActionRow,
  type ButtonProps,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import type { ApplicationsApi, Grant, Installation, Project } from './data/api'
import { useGrants, useProjects, type SaveGrant } from './data/projects'
import { Reading, type Dialog } from './feedback'
import { accessText, GrantDialog, RemoveGrant } from './grant-dialog'

export function GrantCount({
  api,
  id,
}: {
  readonly api: ApplicationsApi
  readonly id: string
}) {
  const t = useMessages()
  const answer = useGrants(api, id)
  if (answer.state === 'loading')
    return <Spinner label={t('placesLoading')} size="sm" />
  if (answer.state === 'failed')
    return (
      <Inline className="items-center gap-2">
        <ErrorMessage>{t('appCountFailed')}</ErrorMessage>
        <Button size="sm" variant="ghost" onClick={answer.onRetry}>
          {t('drawerRetry')}
        </Button>
      </Inline>
    )
  if (!answer.value) return <ErrorMessage>{t('appForbidden')}</ErrorMessage>
  return (
    <Description>
      {t('appProjectCount', { count: answer.value.length })}
    </Description>
  )
}

type Target = { readonly project: Choice; readonly grant: Grant }

function projectChoices(
  t: ReturnType<typeof useMessages>,
  projects: readonly Project[],
): Choice[] {
  const names = new Set<string>()
  const duplicates = new Set<string>()
  for (const { name } of projects) {
    if (names.has(name)) duplicates.add(name)
    names.add(name)
  }
  return projects.map(({ id, name, spaceName }) => ({
    id,
    kind: 'option',
    label:
      spaceName !== undefined && duplicates.has(name)
        ? t('appProjectInSpace', { name, space: spaceName })
        : name,
  }))
}

function Access({
  projects,
  grants,
  save,
}: {
  readonly projects: readonly Project[]
  readonly grants: readonly Grant[]
  readonly save: SaveGrant
}) {
  const t = useMessages()
  const { start: edit, now: editor } = useOpening<Target | undefined>()
  const { start: remove, now: removal } = useOpening<Target>()
  const [add] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const choices = projectChoices(t, projects)
  const byId = new Map(choices.map((project) => [project.id, project]))
  function row(grant: Grant): ActionRow {
    const id = grant.projectId
    const project = byId.get(id)
    const detail = accessText(t, grant)
    if (!project) return { id, name: t('appHiddenProject'), detail }
    const name = project.label
    return {
      id,
      name,
      detail,
      actionLabel: t('appEdit'),
      actionAriaLabel: t('appEditProject', { name }),
      onAction: ({ currentTarget }) => {
        edit({ project, grant }, { current: currentTarget })
      },
      menu: {
        label: t('appMore', { name }),
        items: [
          {
            label: t('appRemove', { name }),
            tone: 'destructive',
            onSelect: (button) => {
              remove({ project, grant }, button)
            },
          },
        ],
      },
    }
  }
  const full = choices.every(({ id }) =>
    grants.some(({ projectId }) => id === projectId),
  )
  return (
    <>
      <ActionList
        label={t('shellProjects')}
        rows={grants.map(row)}
        empty={t('appNoProjects')}
      />
      <div className="flex">
        <Button
          icon="Plus"
          triggerRef={add}
          disabled={full}
          keepsFocus
          onClick={() => {
            edit(undefined, add)
          }}
        >
          {t('appAddProject')}
        </Button>
      </div>
      {full && <Description>{t('appAllProjects')}</Description>}
      {editor && (
        <GrantDialog
          key={editor.number}
          dialog={editor}
          choices={choices}
          grants={grants}
          save={save}
        />
      )}
      {removal && (
        <RemoveGrant
          key={removal.number}
          dialog={
            grants.some(
              ({ projectId }) => projectId === removal.value.grant.projectId,
            )
              ? removal
              : { ...removal, returnFocus: add }
          }
          grants={grants}
          save={save}
        />
      )}
    </>
  )
}

export function Projects({
  api,
  dialog,
}: {
  readonly api: ApplicationsApi
  readonly dialog: Dialog<Installation>
}) {
  const t = useMessages()
  const { grants, projects, save } = useProjects(api, dialog.value.id)
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={t('appProjects', { name: dialog.value.name })}
      description={t('appAccessHint')}
      submitLabel={t('close')}
      onSubmit={dialog.onClose}
    >
      <Reading answer={projects}>
        {(visible) => (
          <Reading answer={grants}>
            {(current) => (
              <Access projects={visible} grants={current} save={save} />
            )}
          </Reading>
        )}
      </Reading>
    </FormDialog>
  )
}
