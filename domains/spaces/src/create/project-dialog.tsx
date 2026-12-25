import { useMessages } from '@aster/i18n/spaces'
import { useAnswer, useKept, useOnScreen, useRefresh } from '@aster/platform'
import {
  Checkbox,
  EmptyState,
  FormDialog,
  FormSkeleton,
  RadioGroup,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import {
  projectsReading,
  templatesReading,
  type NewProject,
  type PlaceRefusal,
  type Project,
  type Space,
  type SpacesApi,
} from '../data/places'
import { NameField, useName } from '../name-field'

// Template ids are non-empty, so an empty string identifies a blank project.
const blank = ''

type NewProjectProps = {
  readonly api: SpacesApi
  readonly space: Space
  readonly onClose: () => void
  readonly onCreated: (project: Project) => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>

export function NewProjectDialog({
  api,
  space,
  open,
  onClose,
  onClosed,
  onCreated,
  returnFocus,
}: NewProjectProps) {
  const t = useMessages()
  const projects = useKept(projectsReading(api))
  const answer = useAnswer({
    ...templatesReading(api),
    select: (items) =>
      items.filter(
        (template) =>
          template.spaceId === undefined ||
          (template.spaceId === space.id && space.role === 'admin'),
      ),
  })
  const templates = answer.state === 'ready' ? answer.value : undefined
  const refresh = useRefresh()
  const isOnScreen = useOnScreen()
  const [text, setText] = useState('')
  const name = useName(text)
  const [choice, setChoice] = useState<string>()
  const [includeSampleData, setIncludeSampleData] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<PlaceRefusal>()
  // The same payload keeps its key, so retrying never creates two projects.
  const [sent, setSent] = useState<{ item: string; key: string }>()
  const selected =
    templates === undefined
      ? undefined
      : choice !== undefined &&
          (choice === blank || templates.some(({ id }) => id === choice))
        ? choice
        : (templates[0]?.id ?? blank)
  const chosen =
    selected !== undefined && selected !== blank
      ? templates?.find(({ id }) => id === selected)
      : undefined
  function refusalText(reason: PlaceRefusal) {
    switch (reason) {
      case 'forbidden':
        return t('projectNewForbidden')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
        return t('projectNewGone')
      case 'failed':
        return t('recordFailed')
    }
  }
  async function create() {
    const payload: NewProject = {
      name: name.name,
      spaceId: space.id,
      ...(chosen && {
        templateId: chosen.id,
        ...(chosen.revision !== undefined && {
          templateRevision: chosen.revision,
        }),
        ...(chosen.sampleDataAvailable === true &&
          includeSampleData && { includeSampleData: true }),
      }),
    }
    const content = JSON.stringify(payload)
    const key = sent?.item === content ? sent.key : api.newKey()
    setSent({ item: content, key })
    setPending(true)
    setRefusal(undefined)
    const result = await api.createProject(key, payload)
    if (typeof result === 'string') {
      setRefusal(result)
      // The form offered something that is not there any more.
      if (result === 'forbidden' || result === 'gone') {
        setIncludeSampleData(false)
        await refresh()
      }
      setPending(false)
      return
    }
    // The next page needs it, also when the list cannot be read right now.
    projects.change((all) => [
      ...all.filter(({ id }) => id !== result.id),
      result,
    ])
    void projects.refresh()
    if (!isOnScreen()) return
    onCreated(result)
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('projectNew')}
      description={t('projectNewDetail')}
      submitLabel={t('createSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('createPending') : undefined}
      blocked={!templates}
      error={refusal && refusalText(refusal)}
      onSubmit={() => {
        if (name.check()) void create()
      }}
    >
      <NameField
        name={name}
        onChange={(next) => {
          setText(next)
          setRefusal(undefined)
        }}
      />
      {answer.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('projectNewTemplatesFailed')}
          action={{
            label: t('drawerRetry'),
            onClick: () => {
              // The button goes.
              name.ask()
              answer.onRetry()
            },
          }}
        />
      ) : templates ? (
        <>
          <RadioGroup
            layout="cards"
            label={t('projectNewTemplate')}
            value={selected}
            disabled={pending}
            onValueChange={(next) => {
              setRefusal(undefined)
              setChoice(next)
              setIncludeSampleData(false)
            }}
            options={[
              ...templates.map((template) => ({
                value: template.id,
                label: template.name,
                ...(template.description !== undefined &&
                  template.description !== '' && {
                    description: template.description,
                  }),
              })),
              {
                value: blank,
                label: t('projectNewBlank'),
                description: t('projectNewBlankDetail'),
              },
            ]}
          />
          {chosen?.sampleDataAvailable === true && (
            <Checkbox
              label={t('projectNewSampleData')}
              checked={includeSampleData}
              disabled={pending}
              onCheckedChange={setIncludeSampleData}
            />
          )}
        </>
      ) : (
        <FormSkeleton label={t('projectNewTemplatesLoading')} />
      )}
    </FormDialog>
  )
}
