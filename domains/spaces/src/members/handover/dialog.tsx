import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/space-settings'
import {
  Button,
  ErrorMessage,
  FormDialogStep,
  FormDialogSteps,
  FormSkeleton,
  SearchSelect,
  type Choice,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import {
  useAllProjects,
  useSpaces,
  useWorkspace,
  type Workspace,
} from '../../data/places'
import type { Places } from '../../places'
import { Fields, labels, option } from './fields'
import { Progress } from './progress'
import { Review } from './review'
import { refusal } from './texts'
import { useHandover, type Task } from './use-handover'

type Props = Task & {
  readonly places: Places
  readonly open: boolean
  readonly returnFocus: ReturnFocus
  readonly onClose: () => void
  readonly onClosed: () => void
}

// The directory has no project context. Check rights and membership for the chosen project only.
function ChooseProject({
  dialog: { places, member, open, onClose },
  onChoose,
}: {
  readonly dialog: Props
  readonly onChoose: (id: string) => void
}) {
  const t = useMessages()
  const projects = useAllProjects(places.api)
  const spaces = useSpaces(places.api)
  const [selected, setSelected] = useState<Choice | null>(null)
  const [focus] = useState({})
  const ready = projects.state === 'ready' && spaces.state === 'ready'
  function projectChoices() {
    if (!ready) return []
    const names = new Map(spaces.value.map((space) => [space.id, space.name]))
    return projects.value.map(({ id, name, spaceId }) => {
      const space = names.get(spaceId)
      return option({
        id,
        name:
          space !== undefined && space !== ''
            ? t('handoverPlace', { name, space })
            : name,
      })
    })
  }
  const items = projectChoices()
  return (
    <FormDialogStep
      open={open}
      onOpenChange={onClose}
      title={t('memberHandover')}
      description={t('handoverProject', { name: member.name })}
      cancelLabel={t('stepCancel')}
      submitLabel={t('handoverContinue')}
      blocked={!selected || !items.some((one) => one.id === selected.id)}
      onSubmit={() => {
        if (selected) onChoose(selected.id)
      }}
    >
      {projects.state === 'failed' || spaces.state === 'failed' ? (
        <>
          <ErrorMessage>{t('projectsFailed')}</ErrorMessage>
          <Button
            onClick={() => {
              if (projects.state === 'failed') projects.onRetry()
              if (spaces.state === 'failed') spaces.onRetry()
            }}
          >
            {t('drawerRetry')}
          </Button>
        </>
      ) : !ready ? (
        <FormSkeleton label={t('placesLoading')} />
      ) : (
        <SearchSelect
          label={t('project')}
          focusRequest={focus}
          placeholder={t('handoverChooseProject')}
          items={items}
          labels={labels(t)}
          value={selected}
          onValueChange={setSelected}
          error={!items.length ? t('handoverAdmin') : undefined}
        />
      )}
    </FormDialogStep>
  )
}

type ProjectProps = {
  readonly dialog: Props
  readonly chooseAgain: (() => void) | undefined
}

function ProjectForm(props: ProjectProps & { readonly workspace: Workspace }) {
  const { dialog, workspace, chooseAgain } = props
  const { open, onClose, places, member, api } = dialog
  const t = useMessages()
  const locale = useLocale()
  const state = useHandover(dialog, workspace)
  const { project } = workspace
  const { directory, job, preview, input, draft } = state
  function link(id: string) {
    const target = places.links.record(project.spaceId, project.id, id)
    return {
      ...target,
      onFollow: () => {
        onClose()
        target.onFollow()
      },
    }
  }
  const description =
    (job || input) && draft.successor
      ? t('handoverTarget', {
          name: member.name,
          successor: draft.successor.label,
          project: project.name,
        })
      : t('handoverSource', { name: member.name, project: project.name })
  const common = {
    open,
    onOpenChange: onClose,
    title: t('memberHandover'),
    description,
  }
  if (job)
    return (
      <FormDialogStep {...common} submitLabel={t('close')} onSubmit={onClose}>
        <Progress
          api={api}
          job={job}
          link={link}
          again={
            directory.state === 'failed' ? (
              <Button onClick={directory.onRetry}>{t('drawerRetry')}</Button>
            ) : directory.state === 'loading' ? (
              <output>{t('placesLoading')}</output>
            ) : !state.present ? (
              <ErrorMessage>{t('handoverMembers')}</ErrorMessage>
            ) : (
              <Button onClick={state.canReview ? state.review : state.back}>
                {t(state.canReview ? 'handoverRemaining' : 'handoverBack')}
              </Button>
            )
          }
        />
      </FormDialogStep>
    )

  const back = input ? state.back : chooseAgain
  const retry = input !== undefined && preview === undefined && !state.loading
  function error() {
    if (input && directory.state === 'ready' && !state.present)
      return t('handoverMembers')
    if (input && state.invalid) return t(state.invalid)
    if (state.refusal === 'connection' && preview)
      return t('handoverNotStarted')
    if (state.refusal) return t(refusal(state.refusal))
    return
  }
  return (
    <FormDialogStep
      {...common}
      submitLabel={t(
        !input ? 'handoverPreview' : retry ? 'drawerRetry' : 'handoverStart',
      )}
      onSubmit={input && !retry ? state.start : state.review}
      cancelLabel={t('stepCancel')}
      beside={
        back && (
          <Button disabled={state.pending} onClick={back}>
            {t('handoverBack')}
          </Button>
        )
      }
      pending={state.pending ? t('handoverStarting') : undefined}
      blocked={input && !retry ? !state.canStart : !state.canReview}
      error={error()}
    >
      {directory.state === 'failed' ? (
        <>
          <ErrorMessage>{t('placesFailed')}</ErrorMessage>
          <Button onClick={directory.onRetry}>{t('drawerRetry')}</Button>
        </>
      ) : directory.state === 'loading' ? (
        <FormSkeleton label={t('placesLoading')} />
      ) : input ? (
        preview ? (
          <Review
            input={input}
            preview={preview}
            link={link}
            types={
              draft.types.length
                ? t('handoverChosenTypes', {
                    names: new Intl.ListFormat(locale).format(
                      draft.types.map((type) => type.label),
                    ),
                  })
                : t('handoverAllTypes')
            }
          />
        ) : (
          state.loading && <FormSkeleton label={t('placesLoading')} />
        )
      ) : !state.present ? (
        <ErrorMessage>{t('handoverMembers')}</ErrorMessage>
      ) : (
        <Fields
          draft={draft}
          types={workspace.types}
          people={state.available}
          onEdit={state.edit}
        />
      )}
    </FormDialogStep>
  )
}

function ProjectDialog(props: ProjectProps & { readonly projectId: string }) {
  const { dialog, projectId, chooseAgain } = props
  const { places, open, onClose } = dialog
  const t = useMessages()
  const answer = useWorkspace(places.api, projectId)
  if (answer.state === 'ready' && answer.value?.role === 'admin')
    return (
      <ProjectForm
        dialog={dialog}
        chooseAgain={chooseAgain}
        workspace={answer.value}
      />
    )
  return (
    <FormDialogStep
      open={open}
      onOpenChange={onClose}
      title={t('memberHandover')}
      description={t(
        answer.state === 'loading'
          ? 'placesLoading'
          : answer.state === 'failed'
            ? 'projectsFailed'
            : 'handoverAdmin',
      )}
      submitLabel={t('close')}
      onSubmit={onClose}
    >
      {answer.state === 'failed' && (
        <Button onClick={answer.onRetry}>{t('drawerRetry')}</Button>
      )}
      {chooseAgain && (
        <Button onClick={chooseAgain}>{t('handoverBack')}</Button>
      )}
    </FormDialogStep>
  )
}

export function HandoverDialog(
  props: Props & { readonly projectId: string | undefined },
) {
  const [selected, choose] = useState<string>()
  const projectId = props.projectId ?? selected
  function clearProject() {
    choose(undefined)
  }
  return (
    <FormDialogSteps
      open={props.open}
      onOpenChange={props.onClose}
      onClosed={props.onClosed}
      returnFocus={props.returnFocus}
    >
      {projectId !== undefined && projectId !== '' ? (
        <ProjectDialog
          dialog={props}
          projectId={projectId}
          chooseAgain={
            selected !== undefined && selected !== '' ? clearProject : undefined
          }
        />
      ) : (
        <ChooseProject dialog={props} onChoose={choose} />
      )}
    </FormDialogSteps>
  )
}
