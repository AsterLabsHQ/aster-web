import { expect, type Locator, type Page } from '@playwright/test'

export async function prepareGridState(
  page: Page,
  grid: Locator,
  locale: 'en' | 'zh-CN',
  state: 'saves' | 'invalid' | 'conflict',
) {
  const zh = locale === 'zh-CN'
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const milestone = (index: number) =>
    grid.locator(
      'tbody tr[data-index="' + String(index) + '"] [aria-colindex="3"]',
    )
  const editor = grid.getByRole('textbox', {
    name: zh ? '里程碑' : 'Milestone',
  })
  const edit = async (index: number, value: string) => {
    await milestone(index).click()
    await page.keyboard.press('F2')
    await expect(editor).toBeFocused()
    await editor.fill(value)
    await page.mouse.move(0, 0)
  }

  if (state === 'saves') {
    await button(zh ? '模拟下次保存失败' : 'Fail next save').click()
    await edit(0, zh ? '发布' : 'Launch')
    await page.keyboard.press('Enter')
    await expect(milestone(0)).toHaveAttribute('aria-invalid', 'true')
    await button(zh ? '暂停保存' : 'Hold saves').click()
    await edit(2, zh ? '内部测试' : 'Pilot')
    await page.keyboard.press('Enter')
    await expect(milestone(2)).toHaveAttribute('aria-busy', 'true')
    await page.keyboard.press('ArrowLeft')
    const title = grid.getByRole('rowheader').nth(2)
    await expect(title).toHaveAttribute('data-active', '')
    await expect(title.locator('[data-grid-edit-affordance]')).toHaveCSS(
      'opacity',
      '1',
    )
    await expect(page.getByRole('tooltip')).toHaveText(await title.innerText())
    return
  }

  const draft = state === 'invalid' ? '' : zh ? '内部测试' : 'Pilot'
  await edit(0, draft)
  if (state === 'conflict') {
    // A remote update leaves focus in the input.
    await button(
      zh ? '更新首行里程碑' : 'Update the first milestone',
    ).dispatchEvent('click')
  }
  const message =
    state === 'invalid'
      ? zh
        ? '请填写里程碑'
        : 'Milestone is required'
      : zh
        ? '编辑期间，里程碑已被修改。'
        : 'The milestone changed while you were editing.'
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue(draft)
  await expect(editor).toHaveAccessibleDescription(message)
  await expect(
    page.getByRole('status').filter({ hasText: message }),
  ).toBeVisible()
  await expect(page.getByRole('tooltip')).toBeHidden()
}
