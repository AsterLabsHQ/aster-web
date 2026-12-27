import { useMessages } from '@aster/i18n/automation'
import {
  Button,
  Description,
  FormGroup,
  IconButton,
  Input,
  Textarea,
} from '@aster/ui'
import type { StepProps } from '../entry'
import { PartChoice } from '../part-choice'
import { messageIssue, noticeFields } from '../step-validation'

export function MessageFields(control: StepProps) {
  const t = useMessages()
  const { context, value, disabled, showErrors, onChange } = control
  const message = value.notificationTemplate ?? { title: '' }
  const { title, fields = [], paragraphs = [] } = message
  const issue = messageIssue(message, context)
  const available = noticeFields(context)
  function change(next: typeof message) {
    onChange({ ...value, notificationTemplate: next })
  }
  function renderField(field: (typeof fields)[number], index: number) {
    const number = index + 1
    return (
      <FormGroup
        key={number}
        label={t('notifyListField', { number })}
        action={
          <IconButton
            icon="X"
            label={t('notifyRemoveField', { number })}
            disabled={disabled}
            onClick={() => {
              change({ ...message, fields: fields.toSpliced(index, 1) })
            }}
          />
        }
      >
        <PartChoice
          parts={available}
          value={field.fieldId}
          label={t('notifyField')}
          disabled={disabled}
          showErrors={showErrors}
          prompt={t('notifyFieldChoose')}
          onChange={(fieldId) => {
            change({
              ...message,
              fields: fields.with(index, {
                fieldId,
                label:
                  field.label ||
                  (available.find(({ id }) => id === fieldId)?.name ?? ''),
              }),
            })
          }}
        />
        <Input
          label={t('notifyFieldLabel')}
          value={field.label}
          disabled={disabled}
          error={
            showErrors && !field.label.trim()
              ? t('notifyCheckField')
              : undefined
          }
          onChange={(label) => {
            change({
              ...message,
              fields: fields.with(index, { ...field, label }),
            })
          }}
        />
      </FormGroup>
    )
  }
  return (
    <>
      <Input
        label={t('notifyTitle')}
        value={title}
        disabled={disabled}
        error={showErrors && !title.trim() ? t('notifyChooseTitle') : undefined}
        onChange={(next) => {
          change({ ...message, title: next })
        }}
      />
      <Textarea
        label={t('notifyParagraphs')}
        value={paragraphs.join('\n')}
        disabled={disabled}
        error={
          issue === 'notifyParagraphLimit' && showErrors ? t(issue) : undefined
        }
        onValueChange={(text) => {
          change({ ...message, paragraphs: text ? text.split('\n') : [] })
        }}
      />
      <Description>{t('notifyLimit')}</Description>
      {fields.map(renderField)}
      {fields.length < 20 && available.length > 0 && (
        <Button
          icon="Plus"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => {
            change({
              ...message,
              fields: [...fields, { fieldId: '', label: '' }],
            })
          }}
        >
          {t('notifyAddField')}
        </Button>
      )}
    </>
  )
}
