import { useMessages } from '@aster/i18n/stories'
import {
  Block,
  Button,
  Inline,
  Input,
  SearchSelect,
  Select,
  Stack,
  Textarea,
  type Choice,
} from '@aster/ui'
import { FormRow, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { useState } from 'react'
import {
  FormExample,
  formArgs,
  useFormChoices,
  type FormArgs,
} from './form-examples'

function Notes({ fit = 'limited' }: { fit?: 'limited' | 'content' }) {
  const t = useMessages()
  const [description, setDescription] = useState('')
  const [invalid, setInvalid] = useState('')
  return (
    <>
      <Textarea
        fit={fit}
        label={t('formDescription')}
        placeholder={t('formPrompt')}
        value={description}
        onValueChange={setDescription}
      />
      <Textarea
        label={t('formHistory')}
        value={t('formNotes')}
        disabled
        onValueChange={setDescription}
      />
      <Textarea
        label={t('gridReview')}
        labelHidden
        placeholder={t('formPrompt')}
        value={invalid}
        error={t('formValidation')}
        onValueChange={setInvalid}
      />
    </>
  )
}

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <Notes />
    </FormExample>
  )
}

const meta = {
  title: 'UI/Textarea',
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta
export const All = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const area = canvas.getByRole('textbox', {
      name: zh ? '描述' : 'Description',
    })
    await userEvent.type(area, 'A{Enter}B')
    await expect(area).toHaveValue('A\nB')
    await userEvent.clear(area)
    await expect(area).toHaveValue('')
    await expect(
      canvas.getByRole('textbox', {
        name: zh ? '上一版本' : 'Previous version',
      }),
    ).toBeDisabled()
    await expect(
      canvas.getByRole('textbox', { name: zh ? '评审中' : 'In review' }),
    ).toHaveAccessibleDescription(
      zh ? '请先填写改动说明。' : 'Describe the change before saving.',
    )
  },
} satisfies StoryObj<typeof meta>

function SizedRow({ size }: { size: 'sm' | 'md' }) {
  const t = useMessages()
  const { people, options, directory } = useFormChoices()
  const [title, setTitle] = useState(t('gridReports'))
  const [status, setStatus] = useState('review')
  const [owner, setOwner] = useState<Choice | null>(people[0])
  const [saved, setSaved] = useState(false)
  return (
    <FormRow>
      <Input
        label={t('gridTitle')}
        value={title}
        onChange={setTitle}
        size={size}
      />
      <Select
        label={t('gridStatus')}
        size={size}
        value={status}
        onValueChange={setStatus}
        options={options}
      />
      <SearchSelect
        label={t('gridOwner')}
        placeholder={t('formEmpty')}
        labels={directory}
        size={size}
        value={owner}
        items={people}
        onValueChange={setOwner}
      />
      <Inline>
        <Button
          size={size}
          disabled={saved}
          onClick={() => {
            setSaved(true)
          }}
        >
          {t('buttonSecondary')}
        </Button>
      </Inline>
    </FormRow>
  )
}

function SheetContent() {
  const t = useMessages()
  const { people, options, directory, labels, statuses } = useFormChoices()
  const [values, setValues] = useState<readonly Choice[]>(people)
  const [status, setStatus] = useState('blocked')
  const [owner, setOwner] = useState<Choice | null>(null)
  const [tags, setTags] = useState<readonly Choice[]>(statuses)
  return (
    <Block title={t('formNew')} type="task">
      <Stack className="gap-4">
        <SizedRow size="sm" />
        <SizedRow size="md" />
        <ThemePair>
          <Stack className="gap-3">
            <SearchSelect
              multiple
              label={t('gridTags')}
              placeholder={t('formEmpty')}
              items={statuses}
              labels={labels}
              value={tags}
              onValueChange={setTags}
            />
            <Select
              label={t('formHistory')}
              options={options}
              value="done"
              disabled
              onValueChange={setStatus}
            />
            <Select
              label={t('gridStage')}
              options={options}
              value={status}
              error={t('formUnavailable')}
              onValueChange={setStatus}
            />
          </Stack>
          <Stack className="gap-3">
            <SearchSelect
              multiple
              label={t('gridReviewers')}
              placeholder={t('formEmpty')}
              items={people}
              labels={directory}
              value={values}
              onValueChange={setValues}
            />
            <SearchSelect
              disabled
              label={t('gridCreator')}
              placeholder={t('formEmpty')}
              items={people}
              labels={directory}
              value={people[3]}
              onValueChange={setOwner}
            />
            <SearchSelect
              label={t('gridApprover')}
              placeholder={t('formEmpty')}
              items={people}
              labels={directory}
              value={owner}
              error={t('formUnavailableOwner')}
              onValueChange={setOwner}
            />
          </Stack>
        </ThemePair>
        <FormNotes />
      </Stack>
    </Block>
  )
}

function FormNotes() {
  const t = useMessages()
  const [text, setText] = useState(t('formNotes'))
  const [error, setError] = useState('')
  return (
    <FormRow multiline>
      <Textarea
        label={t('formDescription')}
        value={text}
        onValueChange={setText}
      />
      <Textarea
        label={t('formHistory')}
        disabled
        value={t('formNotes')}
        onValueChange={setText}
      />
      <Textarea
        label={t('gridReview')}
        value={error}
        onValueChange={setError}
        placeholder={t('formPrompt')}
        error={t('formValidation')}
      />
    </FormRow>
  )
}

export const Sheet: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings} width="sheet">
      <SheetContent />
    </FormExample>
  ),
}

export const Content: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <Notes fit="content" />
    </FormExample>
  ),
  play: All.play,
}
