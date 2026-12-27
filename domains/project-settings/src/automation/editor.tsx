import { useMessages } from '@aster/i18n/automation'
import {
  ConfirmDialog,
  Description,
  FormDialog,
  Input,
  type useOpening,
} from '@aster/ui'
import { useState } from 'react'
import { same } from '../changes'
import { nameProblem } from '../limits'
import { Application } from './application'
import {
  useMembers,
  useRule,
  useWrite,
  type Actions,
  type Project,
} from './data'
import { failureText, Reading } from './feedback'
import {
  canOpen,
  contextOf,
  formOf,
  inputOf,
  type Form,
  type Options,
} from './model'
import { Parts } from './parts'
import type { Executor, Refusal, Rule } from './port'
import { TryRule } from './preview'
import { ruleLine } from './registry'

type Target = { readonly id: string; readonly name?: string }
export type EditorTarget = Target
type Props = {
  readonly project: Project
  readonly actions: Actions
  readonly executors: readonly Executor[]
  readonly dialog: NonNullable<ReturnType<typeof useOpening<Target>>['now']>
}

function ReadOnly({ project, dialog, rule }: Props & { rule: Rule }) {
  const t = useMessages()
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={rule.name}
      description={t('autoReadOnly')}
      submitLabel={t('close')}
      onSubmit={dialog.onClose}
    >
      <Description>{ruleLine(t, project.definition, rule)}</Description>
    </FormDialog>
  )
}

function Conflict({ project, id }: { project: Project; id: string }) {
  const current = useRule(project, id, -1)
  const t = useMessages()
  return (
    <Reading answer={current}>
      {(latest) =>
        typeof latest === 'string' ? (
          t(failureText(latest))
        ) : (
          <Description>
            {t('autoCurrent', {
              name: latest.name,
              summary: ruleLine(t, project.definition, latest),
            })}
          </Description>
        )
      }
    </Reading>
  )
}

function Editor({
  project,
  dialog,
  actions,
  rule,
  options,
  initial,
}: Props & {
  readonly rule: Rule | undefined
  readonly options: Options
  readonly initial: Form
}) {
  const t = useMessages()
  const [form, setForm] = useState(initial)
  const [asking, setAsking] = useState(false)
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const { pending, submit, error, clear } = useWrite()
  const { Guard } = project.links
  const context = contextOf(options, form)
  const dirty = !same(initial, form)
  const stale = error === 'stale'
  const invalid = nameProblem(form.name)
  function change(next: Form) {
    if (!stale) clear()
    setForm(next)
  }
  function save() {
    setTried(true)
    const input = inputOf(form, context)
    if (!input || stale) {
      if (invalid) setFocus({})
      return
    }
    void submit(() => actions.save(dialog.value.id, input), dialog.onClose)
  }
  function close() {
    if (dirty) setAsking(true)
    else dialog.onClose()
  }
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={close}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={rule ? t('autoEdit', { name: rule.name }) : t('autoNew')}
      description={t('autoImmediate')}
      submitLabel={rule ? t('composerSave') : t('autoCreate')}
      cancelLabel={t('stepCancel')}
      onSubmit={save}
      blocked={stale}
      pending={pending ? t('memberSaving') : undefined}
      error={
        error
          ? t(stale ? 'autoKept' : failureText(error))
          : tried && !inputOf(form, context)
            ? t('autoReview')
            : undefined
      }
    >
      {stale && <Conflict project={project} id={dialog.value.id} />}
      <Input
        label={t('autoName')}
        value={form.name}
        focusRequest={focus}
        error={
          tried && invalid
            ? t(invalid === 'missing' ? 'autoMissingName' : 'autoLongName')
            : undefined
        }
        disabled={pending}
        onChange={(name) => change({ ...form, name })}
      />
      <Application
        executors={options.executors}
        value={form.installationId}
        onChange={(installationId) => change({ ...form, installationId })}
        disabled={pending}
        showErrors={tried}
      />
      <Parts
        form={form}
        newId={project.newId}
        context={context}
        onChange={change}
        disabled={pending}
        showErrors={tried}
      />
      {rule && !dirty && !stale ? (
        <TryRule project={project} rule={rule} />
      ) : (
        <Description>{t('autoTrySaved')}</Description>
      )}
      <Guard dirty={dirty && dialog.open}>
        {(leave) => (
          <ConfirmDialog
            open={asking || !!leave}
            onOpenChange={() => {
              setAsking(false)
              leave?.reset()
            }}
            title={t('autoDiscardQuestion')}
            description={t('autoDiscardDetail')}
            confirmLabel={t('autoDiscard')}
            cancelLabel={t('autoStay')}
            onConfirm={() => {
              setAsking(false)
              if (leave) leave.proceed()
              else dialog.onClose()
            }}
          />
        )}
      </Guard>
    </FormDialog>
  )
}

function Prepared({
  source,
  options,
  rule,
}: {
  readonly source: Props
  readonly options: Options
  readonly rule: Rule | undefined
}) {
  // A background read must not replace the revision or input of this opening.
  const [start] = useState(() => ({ rule, initial: formOf(options, rule) }))
  const { project, actions, dialog, executors } = source
  if (!start.initial && start.rule)
    return (
      <ReadOnly
        project={project}
        actions={actions}
        dialog={dialog}
        executors={executors}
        rule={start.rule}
      />
    )
  if (!start.initial) return null
  return (
    <Editor
      project={project}
      actions={actions}
      dialog={dialog}
      executors={executors}
      options={options}
      rule={start.rule}
      initial={start.initial}
    />
  )
}

function WithMembers({ source, rule }: { source: Props; rule?: Rule }) {
  const answer = useMembers(source.project)
  return (
    <Reading answer={answer}>
      {(members) => (
        <Prepared
          source={source}
          options={{
            definition: source.project.definition,
            executors: source.executors,
            members,
          }}
          rule={rule}
        />
      )}
    </Reading>
  )
}

// A rule that cannot be opened says so where the person looks, not below the list.
function Unopened({
  dialog,
  reason,
  onRetry,
}: Pick<Props, 'dialog'> & {
  readonly reason: Refusal
  readonly onRetry?: () => void
}) {
  const t = useMessages()
  return (
    <FormDialog
      open={dialog.open}
      onClosed={dialog.onClosed}
      onOpenChange={dialog.onClose}
      returnFocus={dialog.returnFocus}
      title={dialog.value.name ?? t('autoRules')}
      description={t(failureText(reason))}
      submitLabel={t(onRetry ? 'drawerRetry' : 'close')}
      onSubmit={onRetry ?? dialog.onClose}
    >
      {null}
    </FormDialog>
  )
}

function Existing({ source }: { source: Props }) {
  const { project, dialog, executors, actions } = source
  const answer = useRule(project, dialog.value.id, dialog.number)
  if (answer.state === 'failed')
    return (
      <Unopened
        dialog={dialog}
        reason={answer.state}
        onRetry={answer.onRetry}
      />
    )
  return (
    <Reading answer={answer}>
      {(rule) =>
        typeof rule === 'string' ? (
          <Unopened dialog={dialog} reason={rule} />
        ) : canOpen(rule) ? (
          <WithMembers source={source} rule={rule} />
        ) : (
          <ReadOnly
            project={project}
            actions={actions}
            dialog={dialog}
            executors={executors}
            rule={rule}
          />
        )
      }
    </Reading>
  )
}

export function RuleDialog(props: Props) {
  return props.dialog.value.name === undefined ? (
    <WithMembers source={props} />
  ) : (
    <Existing source={props} />
  )
}
