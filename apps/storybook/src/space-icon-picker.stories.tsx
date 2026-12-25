import { useMessages } from '@aster/i18n/stories'
import { SpaceIconPicker, type SpaceIconOption } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

type IconKey =
  '' | 'building' | 'code' | 'film' | 'layers' | 'rocket' | 'shapes'

function PickerExamples() {
  const t = useMessages()
  const [icon, setIcon] = useState<IconKey>('')
  const [required, setRequired] = useState<IconKey>()
  const options: readonly SpaceIconOption<IconKey>[] = [
    { value: '', icon: 'House', label: t('spaceIconDefault') },
    { value: 'building', icon: 'Building2', label: t('spaceIconBuilding') },
    { value: 'code', icon: 'Code', label: t('spaceIconCode') },
    { value: 'film', icon: 'Film', label: t('spaceIconFilm') },
    { value: 'layers', icon: 'Layers', label: t('spaceIconLayers') },
    { value: 'rocket', icon: 'Rocket', label: t('spaceIconRocket') },
    { value: 'shapes', icon: 'Shapes', label: t('spaceIconShapes') },
  ]
  return (
    <>
      <SpaceIconPicker
        label={t('spaceIconLabel')}
        value={icon}
        onValueChange={setIcon}
        options={options}
      />
      <SpaceIconPicker
        label={t('spaceIconDisabled')}
        value="shapes"
        onValueChange={() => undefined}
        disabled
        options={options}
      />
      <SpaceIconPicker
        label={t('spaceIconRequired')}
        value={required}
        onValueChange={setRequired}
        error={required === undefined ? t('spaceIconError') : undefined}
        options={options}
      />
    </>
  )
}

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="choices">
      <PickerExamples />
    </FormExample>
  )
}

const meta = {
  title: 'UI/Space icon picker',
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const picker = canvas.getByRole('radiogroup', {
      name: zh ? '空间图标' : 'Space icon',
    })
    const inPicker = within(picker)
    const house = inPicker.getByRole('radio', { name: zh ? '默认' : 'Default' })
    const building = inPicker.getByRole('radio', {
      name: zh ? '建筑' : 'Building',
    })
    const rocket = inPicker.getByRole('radio', {
      name: zh ? '火箭' : 'Rocket',
    })
    await expect(inPicker.getAllByRole('radio')).toHaveLength(7)
    await expect(house).toBeChecked()

    await userEvent.click(house)
    await userEvent.keyboard('{ArrowRight}')
    await expect(building).toHaveFocus()
    await expect(building).toBeChecked()
    await userEvent.keyboard('{ArrowLeft}')
    await expect(house).toHaveFocus()
    await expect(house).toBeChecked()

    await userEvent.click(rocket)
    await expect(rocket).toBeChecked()

    const locked = canvas.getByRole('radiogroup', {
      name: zh ? '已锁定图标' : 'Locked icon',
    })
    const inLocked = within(locked)
    await expect(locked).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(
      inLocked.getByRole('radio', { name: zh ? '代码' : 'Code' }),
    )
    await expect(
      inLocked.getByRole('radio', { name: zh ? '图形' : 'Shapes' }),
    ).toBeChecked()

    const required = canvas.getByRole('radiogroup', {
      name: zh ? '必选图标' : 'Required icon',
    })
    await expect(required).toBeInvalid()
    await expect(required).toHaveAccessibleDescription(
      zh ? '请选择图标。' : 'Choose an icon.',
    )
    const film = within(required).getByRole('radio', {
      name: zh ? '影视' : 'Film',
    })
    await userEvent.click(film)
    await expect(film).toBeChecked()
    await expect(required).toBeValid()
    await expect(required).not.toHaveAccessibleDescription()
  },
}
