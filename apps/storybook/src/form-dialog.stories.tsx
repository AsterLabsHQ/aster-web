import { useMessages } from '@aster/i18n/stories'
import {
  boardHold,
  Button,
  CopyField,
  DateField,
  FormDialog,
  FormSkeleton,
  Input,
  SearchSelect,
  Textarea,
  type CalendarDate,
  type Choice,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { useDateConfig } from './date-examples'
import {
  FormExample,
  formArgs,
  popupGone,
  useFormChoices,
  type FormArgs,
} from './form-examples'

function Handover({ locale }: Pick<FormArgs, 'locale'>) {
  const t = useMessages()
  const { people, directory } = useFormChoices()
  const dates = useDateConfig(locale)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [link, setLink] = useState('')
  const [person, setPerson] = useState<Choice | null>(null)
  const [due, setDue] = useState<CalendarDate>()
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  // The first answer is a refusal.
  const [request, setRequest] = useState<'idle' | 'pending' | 'failed'>('idle')
  useEffect(() => {
    if (request !== 'pending') return
    return boardHold(() => {
      setRequest('failed')
    })
  }, [request])
  function show() {
    setNote('')
    setLink('')
    setPerson(null)
    setDue(undefined)
    setTried(false)
    setFocus(undefined)
    setRequest('idle')
    setOpen(true)
  }
  function submit() {
    setTried(true)
    if (note.trim() === '') setFocus({})
    else if (request === 'idle') setRequest('pending')
    else setOpen(false)
  }
  return (
    <>
      <Button onClick={show}>{t('formHandOver')}</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t('formHandOver')}
        description={t('formHandOverDetail')}
        submitLabel={t('formHandOverSend')}
        cancelLabel={t('confirmDraft')}
        pending={request === 'pending' ? t('gridSaving') : undefined}
        error={request === 'failed' ? t('confirmRefusal') : undefined}
        onSubmit={submit}
      >
        <Textarea
          label={t('formNote')}
          value={note}
          onValueChange={setNote}
          error={tried && note.trim() === '' ? t('formNoteMissing') : undefined}
          focusRequest={focus}
        />
        <Input
          size="md"
          label={t('formLink')}
          value={link}
          onChange={setLink}
        />
        <SearchSelect
          label={t('gridOwner')}
          placeholder={t('formEmpty')}
          items={people}
          labels={directory}
          value={person}
          onValueChange={setPerson}
        />
        <DateField
          form={{ error: undefined }}
          single
          label={t('gridSchedule')}
          placeholder={t('formEmpty')}
          formatRange={(start) => start}
          dates={dates}
          start={due}
          end={undefined}
          onChange={setDue}
        />
      </FormDialog>
    </>
  )
}

function Loading() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true)
        }}
      >
        {t('formHandOver')}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t('formHandOver')}
        description={t('formHandOverDetail')}
        submitLabel={t('formHandOverSend')}
        cancelLabel={t('confirmDraft')}
        blocked
        onSubmit={() => {
          setOpen(false)
        }}
      >
        <Input
          size="md"
          label={t('formNote')}
          value={title}
          onChange={setTitle}
        />
        <FormSkeleton label={t('createLoading')} />
      </FormDialog>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <Handover locale={settings.locale} />
    </FormExample>
  )
}

const meta = {
  title: 'UI/Form dialog',
  parameters: { layout: 'fullscreen' },
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Fields: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button')
    await userEvent.click(trigger)
    const dialog = within(await canvas.findByRole('dialog'))
    const note = dialog.getByRole('textbox', { name: 'Note' })
    await waitFor(async () => {
      await expect(note).toHaveFocus()
    })
    const send = dialog.getByRole('button', { name: 'Hand over' })
    await userEvent.click(send)
    await expect(note).toHaveFocus()
    await expect(note).toBeInvalid()
    await userEvent.type(note, 'Texts are done')
    const owner = dialog.getByRole('combobox', { name: 'Assignee' })
    await userEvent.click(owner)
    await userEvent.click(
      await canvas.findByRole('option', { name: 'Maya Patel' }),
    )
    await expect(owner).toHaveTextContent('Maya Patel')
    const date = dialog.getByRole('button', { name: /^Schedule/ })
    await userEvent.click(date)
    await canvas.findByRole('dialog', { name: 'Schedule' })
    // Escape closes only the picker.
    await userEvent.keyboard('{Escape}')
    await expect(date).toHaveFocus()
    await expect(note).toHaveValue('Texts are done')
    // Enter in a field of one line sends the form. Nothing closes it meanwhile.
    await userEvent.type(
      dialog.getByRole('textbox', { name: 'Link' }),
      '#{Enter}',
    )
    await expect(send).toHaveAttribute('aria-busy', 'true')
    await userEvent.keyboard('{Escape}')
    // A refusal keeps the text.
    await expect(await dialog.findByRole('alert')).toBeVisible()
    await expect(note).toHaveValue('Texts are done')
    await userEvent.click(send)
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}

function SingleActionCopyDemo() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  return (
    <>
      <Button
        onClick={() => {
          setCopied(false)
          setOpen(true)
        }}
      >
        {t('copyFieldOpen')}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t('copyFieldTitle')}
        description={t('copyFieldDescription')}
        submitLabel={t('copyFieldDone')}
        onSubmit={() => {
          setOpen(false)
        }}
      >
        <CopyField
          label={t('copyFieldLabel')}
          value={t('copyFieldValue')}
          copyLabel={t('copyFieldCopy')}
          copiedLabel={t('copyFieldCopied')}
          copied={copied}
          detail={t('copyFieldDetail')}
          onCopy={() => {
            setCopied(true)
          }}
        />
      </FormDialog>
    </>
  )
}

export const SingleActionCopy: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <SingleActionCopyDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const opener = canvas.getByRole('button', {
      name: zh ? '分享链接' : 'Share link',
    })
    await userEvent.click(opener)
    const dialog = within(await canvas.findByRole('dialog'))
    const field = dialog.getByRole('textbox', {
      name: zh ? '设置链接' : 'Setup link',
    })
    await expect(field).toHaveAttribute('readonly')
    await expect(field).toHaveValue('https://aster.example/setup')
    await userEvent.click(
      dialog.getByRole('button', { name: zh ? '复制' : 'Copy' }),
    )
    // The dialog can still be fading in.
    await waitFor(async () => {
      await expect(
        dialog.getByRole('button', { name: zh ? '已复制' : 'Copied' }),
      ).toBeVisible()
    })
    await userEvent.click(
      dialog.getByRole('button', { name: zh ? '完成' : 'Done' }),
    )
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(opener).toHaveFocus()
    })
  },
}

export const FieldsLoading: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <Loading />
    </FormExample>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'))
    const dialog = within(await canvas.findByRole('dialog'))
    const note = dialog.getByRole('textbox', { name: 'Note' })
    await waitFor(async () => {
      await expect(note).toHaveFocus()
    })
    await expect(dialog.getByText(/fields/)).toHaveRole('status')
    // A person can write already. Nothing goes before the fields are there.
    await userEvent.type(note, 'Texts are done{Enter}')
    await expect(note).toHaveValue('Texts are done')
    await expect(
      dialog.getByRole('button', { name: 'Hand over' }),
    ).toHaveAttribute('aria-disabled', 'true')
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
  },
}

function DestructiveDemo() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const expected = t('actionListItemOne')
  const mismatch = typed !== expected
  return (
    <>
      <Button
        variant="destructive"
        onClick={() => {
          setTyped('')
          setTried(false)
          setFocus(undefined)
          setOpen(true)
        }}
      >
        {t('formDestructiveTrigger')}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t('formDestructiveTitle')}
        description={t('formDestructiveDetail')}
        submitLabel={t('formDestructiveTrigger')}
        cancelLabel={t('confirmDraft')}
        tone="destructive"
        onSubmit={() => {
          setTried(true)
          if (mismatch) setFocus({})
          else setOpen(false)
        }}
      >
        <Input
          label={t('placeName')}
          value={typed}
          onChange={setTyped}
          error={tried && mismatch ? t('formDestructiveMismatch') : undefined}
          focusRequest={focus}
        />
      </FormDialog>
    </>
  )
}

export const Destructive: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <DestructiveDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button', { name: 'Move to recycle bin' })
    await userEvent.click(trigger)
    const dialog = within(await canvas.findByRole('dialog'))
    const field = dialog.getByRole('textbox', { name: 'Name' })
    await waitFor(async () => {
      await expect(field).toHaveFocus()
    })
    const submit = dialog.getByRole('button', { name: 'Move to recycle bin' })
    await userEvent.type(field, 'Wrong')
    await userEvent.click(submit)
    await expect(field).toBeInvalid()
    await expect(field).toHaveFocus()
    await userEvent.clear(field)
    await userEvent.type(field, 'Apollo{Enter}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}
