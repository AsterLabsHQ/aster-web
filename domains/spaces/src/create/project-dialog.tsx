import { useMessages } from '@aster/i18n'
import { useAnswer, useKept } from '@aster/platform'
import {
  Checkbox,
  EmptyState,
  FormDialog,
  FormSkeleton,
  Input,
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

const maxNameLength = 120
// Template ids are non-empty, so an empty string identifies a blank project.
const blank = ''

type NewProjectProps = {
  readonly api: SpacesApi
  readonly space: Space
  readonly open: boolean
  readonly onClose: () => void
  readonly onCreated: (project: Project) => void
} & Pick<FormDialogProps, 'returnFocus'>

export function NewProjectDialog({
  api,
  space,
  open,
  onClose,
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
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [choice, setChoice] = useState<string>()
  const [includeSampleData, setIncludeSampleData] = useState(false)
  const [request, setRequest] = useState<
    'idle' | 'pending' | 'done' | { readonly refusal: string }
  >('idle')
  // The same payload keeps its key, so retrying never creates two projects.
  const [sent, setSent] = useState<{ item: string; key: string }>()
  if (open && request === 'done') {
    // Keep what was typed while the dialog fades out; the next opening starts empty.
    setName('')
    setTried(false)
    setFocus(undefined)
    setChoice(undefined)
    setIncludeSampleData(false)
    setSent(undefined)
    setRequest('idle')
  }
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
  function validate(value: string) {
    const trimmed = value.trim()
    if (trimmed === '') return t('projectNewNameRequired')
    if (trimmed.length > maxNameLength)
      return t('textMost', { most: maxNameLength })
    return undefined
  }
  function refusalText(refusal: PlaceRefusal) {
    switch (refusal) {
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
  async function submit() {
    setTried(true)
    if (validate(name) !== undefined) {
      setFocus({})
      return
    }
    if (!templates) return
    const payload: NewProject = {
      name: name.trim(),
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
    setRequest('pending')
    const result = await api.createProject(key, payload)
    if (typeof result === 'string') {
      setRequest({ refusal: refusalText(result) })
      return
    }
    await projects.refresh()
    setRequest('done')
    onCreated(result)
    onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={() => {
        if (typeof request === 'object') setRequest('idle')
        onClose()
      }}
      returnFocus={returnFocus}
      title={t('projectNew')}
      description={t('projectNewDetail')}
      submitLabel={t('createSubmit')}
      cancelLabel={t('stepCancel')}
      pending={request === 'pending' ? t('createPending') : undefined}
      blocked={!templates}
      error={
        request === 'pending' || typeof request !== 'object'
          ? undefined
          : request.refusal
      }
      onSubmit={() => {
        void submit()
      }}
    >
      <Input
        label={t('projectNewName')}
        value={name}
        disabled={request === 'pending'}
        onChange={setName}
        error={tried ? validate(name) : undefined}
        focusRequest={focus}
      />
      {answer.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('projectNewTemplatesFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : templates ? (
        <>
          <RadioGroup
            layout="cards"
            label={t('projectNewTemplate')}
            value={selected}
            disabled={request === 'pending'}
            onValueChange={(next) => {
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
              disabled={request === 'pending'}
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
