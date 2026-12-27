import { useMessages } from '@aster/i18n/project-settings'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import {
  Block,
  BlockForm,
  EmptyState,
  ErrorMessage,
  Input,
  PlaceSkeleton,
  Stack,
  Switch,
  useToast,
} from '@aster/ui'
import { useState } from 'react'
import { basicsReading, type Basics, type Refusal } from '../api'
import { longestName, nameProblem } from '../limits'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'

type Props = Pick<SectionProps, 'api' | 'projectId'> & {
  readonly basics: Basics
}

function useBasics({ api, projectId }: Omit<Props, 'basics'>) {
  const reading = basicsReading(api, projectId)
  const kept = useKept(reading)
  const refresh = useRefresh()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  // The name stands in many places, and a refusal says that this page is out of date.
  async function save(change: Parameters<typeof api.saveBasics>[1]) {
    setPending(true)
    setRefusal(undefined)
    const result = await api.saveBasics(projectId, change)
    if (typeof result === 'string') {
      setRefusal(result)
      if (result === 'stale') await kept.read()
    } else kept.change(() => result)
    await refresh()
    setPending(false)
    return typeof result !== 'string'
  }
  return { pending, refusal, save }
}

function NameForm({ api, projectId, basics }: Props) {
  const t = useMessages()
  const { show } = useToast()
  const { pending, refusal, save } = useBasics({ api, projectId })
  const [draft, setDraft] = useState<string>()
  const [focus, setFocus] = useState<object>()
  const name = draft ?? basics.name
  const problem = nameProblem(name)
  async function rename() {
    const next = name.trim()
    // The name that the person sees. After a conflict that is the newer one.
    if (await save({ name: next, expectedName: basics.name })) {
      setDraft(undefined)
      show({ tone: 'success', title: t('basicsRenamed', { name: next }) })
    }
  }
  return (
    <BlockForm
      title={t('basics')}
      submitLabel={t('basicsRename')}
      unchanged={name.trim() === basics.name}
      pending={pending ? t('memberSaving') : undefined}
      error={
        refusal &&
        (refusal === 'stale'
          ? t('basicsOvertaken', { name: basics.name })
          : refusalText(t, refusal))
      }
      onSubmit={() => {
        if (problem) setFocus({})
        else void rename()
      }}
    >
      <Input
        label={t('basicsName')}
        value={name}
        onChange={setDraft}
        focusRequest={focus}
        error={
          focus && problem
            ? problem === 'missing'
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
      />
    </BlockForm>
  )
}

function Requests({ api, projectId, basics }: Props) {
  const t = useMessages()
  const { pending, refusal, save } = useBasics({ api, projectId })
  return (
    <Block title={t('requestSettings')} description={t('requestReviewers')}>
      <Switch
        label={t('requestSwitch')}
        description={t('requestSwitchDetail')}
        checked={basics.accessRequestsEnabled}
        pending={pending ? t('memberSaving') : undefined}
        onCheckedChange={(accessRequestsEnabled) => {
          const { name } = basics
          void save({ name, expectedName: name, accessRequestsEnabled })
        }}
      />
      {refusal && (
        <ErrorMessage>
          {refusal === 'stale'
            ? t('requestNameChanged')
            : refusalText(t, refusal)}
        </ErrorMessage>
      )}
    </Block>
  )
}

// What a project has besides its configuration. It applies at once, without a draft.
export function BasicsSection({ api, projectId }: SectionProps) {
  const t = useMessages()
  const answer = useAnswer({
    ...basicsReading(api, projectId),
    select: (value) => value,
  })
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const { value } = answer
  return (
    <Stack className="gap-4">
      <NameForm api={api} projectId={projectId} basics={value} />
      <Requests api={api} projectId={projectId} basics={value} />
    </Stack>
  )
}
