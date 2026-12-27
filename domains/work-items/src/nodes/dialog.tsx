import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  Description,
  FormDialog,
  Select,
  Textarea,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { EditorPage } from '../fields'
import { FormField } from '../form-fields'
import type { RecordDetail, RecordType } from '../record/api'
import { toRecordChange } from '../record/definition'
import { peopleOf, toMention } from '../record/members'
import { useFieldForm } from '../use-field-form'
import type { NodeAnswer } from './api'
import type { FlowStep } from './graph'
import {
  staysOpen,
  type NodeActionKind,
  type NodeNeeds,
  type Question,
} from './questions'
import { actionTexts, questionTexts } from './texts'
import { TipConfirmation } from './tip-confirmation'

const mostText = 1000

function NodeQuestion({
  question: { id, required, options },
  value,
  error,
  focusRequest,
  disabled,
  onChange,
}: {
  question: Question
  value: string
  error: string | undefined
  focusRequest: object | undefined
  disabled: boolean
  onChange: (id: Question['id'], value: string) => void
}) {
  const t = useMessages()
  const { label, placeholder } = questionTexts(t, id)
  function change(next: string) {
    onChange(id, next)
  }
  return options ? (
    <Select
      label={label}
      placeholder={placeholder}
      options={options.map((option) => ({
        value: option.id,
        label: option.name,
      }))}
      value={value}
      error={error}
      focusRequest={focusRequest}
      disabled={disabled}
      onValueChange={change}
    />
  ) : (
    <Textarea
      label={required ? label : t('stepOptional', { field: label })}
      value={value}
      error={error}
      focusRequest={focusRequest}
      disabled={disabled}
      onValueChange={change}
    />
  )
}

function useQuestions(questions: readonly Question[]) {
  const t = useMessages()
  const [answers, setAnswers] = useState<ReadonlyMap<string, string>>(
    () =>
      // With one choice there is nothing to choose.
      new Map(
        questions.flatMap(({ id, options }) => {
          const only = options?.length === 1 ? options[0]?.id : undefined
          return only === undefined ? [] : [[id, only] as const]
        }),
      ),
  )
  // The questions show what is wrong only after the first attempt.
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<{ id: string }>()
  function check({ id, required, options }: Question) {
    const text = answers.get(id)?.trim() ?? ''
    // What was chosen can be gone from the list meanwhile.
    const gone = options?.some((option) => option.id === text) === false
    if (required && (text === '' || gone))
      return options ? t('nodeChoiceMissing') : t('nodeTextMissing')
    return text.length > mostText
      ? t('nodeTextLong', { count: mostText })
      : undefined
  }
  return {
    answers,
    change: (id: string, value: string) => {
      setAnswers(new Map(answers).set(id, value))
    },
    // The server keeps these texts on one line.
    textOf: (id: string) =>
      questions.some((question) => question.id === id)
        ? (answers.get(id) ?? '').trim().replace(/\s+/g, ' ')
        : '',
    errorOf: (question: Question) => (tried ? check(question) : undefined),
    focusOf: ({ id }: Question) => (focus?.id === id ? focus : undefined),
    // Whether the answers can go. The first one that is wrong takes the focus.
    accept: () => {
      setTried(true)
      const wrong = questions.find((question) => check(question) !== undefined)
      setFocus(wrong && { id: wrong.id })
      return !wrong
    },
  }
}

// Asks for what an action of a node needs. It stays open until the server took it, so
// nothing that a person wrote is lost.
export function NodeActionDialog({
  kind,
  step,
  needs,
  detail,
  type,
  me,
  page,
  open,
  ended,
  returnFocus,
  onSubmit,
  onClose,
  onClosed,
}: {
  kind: NodeActionKind
  step: FlowStep
  needs: NodeNeeds
  detail: RecordDetail
  type: RecordType
  me: string
  page: EditorPage
  // The node moved on, or the right to act is gone.
  ended: boolean
  // Resolves to the reason when the server refuses.
  onSubmit: (answer: NodeAnswer) => Promise<string | undefined>
  onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const locale = useLocale()
  const { form, questions, ends, dialog } = needs
  const own = useQuestions(questions)
  const stays = staysOpen(step, kind, questions, own.answers)
  const fields = stays ? [] : form.fields
  const entry = useFieldForm(form.before, () => fields)
  const [request, setRequest] = useState<
    'idle' | 'pending' | { readonly refusal: string }
  >('idle')
  const pending = request === 'pending'
  const over = !pending && (ended || !dialog)
  const lacking = stays ? [] : form.lacking
  function answer(): NodeAnswer | undefined {
    const reason = own.textOf('reason')
    if (kind === 'return')
      return { action: kind, targetNodeId: own.textOf('target'), reason }
    const change = toRecordChange(
      { record: detail.record, fields: form.raw },
      type,
      { values: entry.changed() },
    )
    if (change === undefined || change === 'moved') return undefined
    const comment = own.textOf('comment')
    const overall = own.textOf('overall')
    const result = {
      ...(change.values && { values: change.values }),
      ...(comment !== '' && { comment }),
      ...(overall !== '' && { overallConclusionId: overall }),
    }
    const conclusion = own.textOf('conclusion')
    return kind === 'confirm'
      ? {
          ...result,
          action: kind,
          ...(conclusion !== '' && { conclusionId: conclusion }),
        }
      : { ...result, action: kind, reason }
  }
  async function send(next: NodeAnswer) {
    setRequest('pending')
    const refusal = await onSubmit(next)
    setRequest(refusal === undefined ? 'idle' : { refusal })
    if (refusal === undefined) onClose()
  }
  function submit() {
    const answered = own.accept()
    // Everything that is wrong shows, and only the first one takes the focus.
    const filled = entry.accept(answered)
    if (!answered || !filled) return
    const next = answer()
    if (!next) {
      setRequest({ refusal: t('nodeStale') })
      return
    }
    void send(next)
  }
  function forget() {
    if (typeof request === 'object') setRequest('idle')
  }
  const error = over
    ? t('nodeOver')
    : lacking.length > 0
      ? t('nodeLacking', {
          fields: new Intl.ListFormat(locale).format(lacking),
        })
      : typeof request === 'object'
        ? request.refusal
        : undefined
  const sending = pending ? t('nodeSending') : undefined
  if (dialog?.kind === 'confirm')
    return (
      <TipConfirmation
        open={open}
        onOpenChange={onClose}
        onClosed={onClosed}
        returnFocus={returnFocus}
        name={step.definition.name}
        description={dialog.tip}
        confirmLabel={t('flowComplete')}
        pending={sending}
        error={error}
        blocked={over}
        onConfirm={() => {
          void send({ action: 'confirm' })
        }}
      />
    )
  const people = peopleOf(detail.members, me)
  const mentions = detail.members.map(toMention)
  const { title, description, submitLabel } = actionTexts(
    t,
    kind,
    step.definition.name,
    !ends ? 'others' : stays ? 'stays' : 'ends',
  )
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={title}
      description={dialog?.tip ?? description}
      submitLabel={submitLabel}
      cancelLabel={t('stepCancel')}
      pending={sending}
      error={error}
      blocked={over || lacking.length > 0}
      onSubmit={submit}
    >
      {dialog?.tip !== undefined && <Description>{description}</Description>}
      {questions.map((question) => (
        <NodeQuestion
          key={question.id}
          question={question}
          value={own.answers.get(question.id) ?? ''}
          error={own.errorOf(question)}
          focusRequest={own.focusOf(question)}
          disabled={pending}
          onChange={(id, value) => {
            forget()
            own.change(id, value)
          }}
        />
      ))}
      {fields.map((field) => (
        <FormField
          key={field.id}
          field={field}
          value={entry.values.get(field.id)}
          error={entry.errorOf(field)}
          focusRequest={entry.focusOf(field)}
          page={page}
          people={people}
          mentions={mentions}
          onChange={(value) => {
            forget()
            entry.change(field.id, value)
          }}
        />
      ))}
    </FormDialog>
  )
}
