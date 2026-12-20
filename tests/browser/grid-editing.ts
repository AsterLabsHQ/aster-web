import { expect, type Locator, type Page } from '@playwright/test'

async function expectOutline(cell: Locator, token: '--invalid' | '--ring') {
  const color = await cell.evaluate((element, name) => {
    const probe = document.createElement('span')
    probe.style.color = getComputedStyle(element).getPropertyValue(name)
    if (probe.style.color === '') throw Error('Missing color ' + name)
    element.append(probe)
    try {
      return getComputedStyle(probe).color
    } finally {
      probe.remove()
    }
  }, token)
  await expect(cell).toHaveCSS('outline-color', color)
}

export async function expectActive(grid: Locator, cell: Locator) {
  await expect(grid).toBeFocused()
  await expect(cell).toBeInViewport()
  await expect
    .poll(() =>
      cell.evaluate((element) => {
        const id = element
          .closest('table')
          ?.getAttribute('aria-activedescendant')
        return id != null && document.getElementById(id) === element
      }),
    )
    .toBe(true)
}

async function checkScroll(page: Page, grid: Locator, editor: Locator) {
  await editor.fill('Keep draft')
  await editor.press('ArrowLeft')
  const original = await editor.evaluateHandle(
    (input: HTMLInputElement) => input,
  )
  const selection = () =>
    original.evaluate((input) => ({
      focused: input.isConnected && document.activeElement === input,
      draft: input.value,
      start: input.selectionStart,
      end: input.selectionEnd,
    }))
  const caret = 'Keep draf'.length
  const before = {
    focused: true,
    draft: 'Keep draft',
    start: caret,
    end: caret,
  }
  await expect.poll(selection).toEqual(before)
  await grid.evaluate((table) => {
    table.scrollTop = table.scrollHeight
  })
  await expect(grid.locator('tbody tr').last()).toBeInViewport()
  await expect
    .poll(() =>
      grid.evaluate(
        (table) =>
          table
            .querySelector('tbody tr:last-child')
            ?.getAttribute('aria-rowindex') ===
          table.getAttribute('aria-rowcount'),
      ),
    )
    .toBe(true)
  await expect(editor).not.toBeInViewport()
  expect(await selection()).toEqual(before)
  await page.keyboard.press('ArrowLeft')
  await expect(editor).toBeInViewport({ ratio: 1 })
  await expect
    .poll(selection)
    .toEqual({ ...before, start: caret - 1, end: caret - 1 })
  await original.dispose()
}

async function checkComposition(
  page: Page,
  grid: Locator,
  cell: Locator,
  editor: Locator,
) {
  const session = await page.context().newCDPSession(page)
  try {
    await page.keyboard.press('Enter')
    await editor.fill('')
    const text = 'zhonghuarenmingongheguo'
    await session.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    })
    await expect(editor).toHaveValue(text)
    await page.keyboard.press('Enter')
    await expect(editor).toBeFocused()
    await expect(editor).toHaveValue(text)
    await session.send('Input.insertText', {
      text: '中华人民共和国第一阶段完成',
    })
    const limited = '中华人民共和国第一阶段完'
    await expect(editor).toHaveValue(limited)
    await page.keyboard.press('Enter')
    await expectActive(grid, cell)
    await expect(cell).toHaveText(limited)
  } finally {
    await session.detach()
  }
}

export async function checkEditing(
  page: Page,
  grid: Locator,
  browserName: string,
) {
  const row = grid.getByRole('row').nth(1)
  const title = row.getByRole('rowheader')
  const cell = row.locator('[aria-colindex="3"]')
  const id = row.locator('[aria-colindex="4"]')
  const editor = grid.getByRole('textbox', { name: 'Milestone' })
  const key = (value: string) => page.keyboard.press(value)
  const hold = page.getByRole('button', { name: 'Hold saves' })
  const release = page.getByRole('button', { name: 'Release saves' })
  await hold.click()
  await title.hover()
  await title.locator('[data-grid-edit-affordance]').click()
  await expect(grid.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await expect(title).toHaveCSS('outline-width', '2px')
  await key('Escape')
  await expectActive(grid, title)
  await cell.click()
  await expectActive(grid, cell)
  await expectOutline(cell, '--ring')
  await expect(id).toHaveAttribute('aria-readonly', 'true')
  await expect(
    grid.getByRole('row').nth(2).getByRole('rowheader'),
  ).toHaveAttribute('aria-readonly', 'true')
  await cell.hover()
  await page.mouse.down()
  try {
    await id.hover()
    await expect(id).toHaveAttribute('aria-selected', 'true')
    await cell.hover()
  } finally {
    await page.mouse.up()
  }
  await expectActive(grid, cell)
  await key('Shift+ArrowRight')
  await expect(id).toHaveAttribute('aria-selected', 'true')
  await key('Enter')
  await expect(editor).toBeFocused()
  await expect(id).not.toHaveAttribute('aria-selected', 'true')
  expect(
    await editor.evaluate((input) => {
      const copy = new ClipboardEvent('copy', {
        bubbles: true,
        cancelable: true,
      })
      Object.defineProperty(copy, 'clipboardData', {
        value: new DataTransfer(),
      })
      return input.dispatchEvent(copy)
    }),
  ).toBe(true)
  await key('Escape')
  await cell.click()
  await expect(editor).toBeFocused()
  await expect(grid).not.toHaveAttribute('aria-activedescendant', /.*/)
  await editor.fill('Draft')
  await editor.dispatchEvent('focusout', { relatedTarget: null })
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('Draft')
  await expect(cell).not.toHaveAttribute('aria-busy', 'true')
  await editor.dispatchEvent('compositionstart', { data: '' })
  await key('Enter')
  await expect(editor).toBeFocused()
  await editor.dispatchEvent('compositionend', { data: 'Draft' })
  for (const guard of [{ isComposing: true }, { keyCode: 229 }]) {
    await editor.dispatchEvent('keydown', { key: 'Enter', ...guard })
    await expect(editor).toBeFocused()
    await expect(editor).toHaveValue('Draft')
  }
  await checkScroll(page, grid, editor)
  await key('Escape')
  await expectActive(grid, cell)
  await expect(cell).toHaveText('Public beta')
  await key('F2')
  await editor.fill('')
  await key('Tab')
  await expect(editor).toBeFocused()
  await expect(editor).toHaveAccessibleDescription('Milestone is required')
  await expect(cell).toHaveAttribute('aria-invalid', 'true')
  await expectOutline(cell, '--invalid')
  await expect(
    page.getByRole('status').filter({ hasText: 'Milestone is required' }),
  ).toBeVisible()
  await id.click()
  await expect(editor).toBeFocused()
  const outside = page.getByLabel('Failure message')
  await outside.click()
  await expect(outside).toBeFocused()
  await expect(cell).toHaveCSS('outline-width', '2px')
  await expectOutline(cell, '--invalid')
  await key('End')
  await key('x')
  await key('Backspace')
  await expect(outside).toBeFocused()
  await expect(editor).toHaveValue('')
  await key('Shift+Tab')
  await expect(editor).toBeFocused()
  await editor.fill('Release')
  // Observe the cell at every rendering opportunity, starting before exit.
  const frames = await cell.evaluateHandle((element) => {
    const table = element.closest('table')
    if (!table) throw Error('Missing grid')
    const samples: string[] = []
    const sample = () => {
      const current = table.querySelector(
        'tr[aria-rowindex="2"] [aria-colindex="3"]',
      )
      if (!current?.querySelector('input')) {
        samples.push(current?.textContent ?? '')
        if (current?.getAttribute('aria-busy') !== 'true') return
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return samples
  })
  await key('Tab')
  await expectActive(grid, id)
  await expect(cell).toHaveAttribute('aria-busy', 'true')
  await key('F2')
  await expectActive(grid, id)
  await key('ArrowLeft')
  await key('F2')
  await expectActive(grid, cell)
  await key('ArrowRight')
  await expect
    .poll(() => frames.evaluate((values) => values.at(-1)))
    .toBe('ReleaseSaving')
  await release.click()
  await expect(cell).toHaveText('Release')
  await expect
    .poll(() => frames.evaluate((values) => values.at(-1)))
    .toBe('Release')
  const samples = await frames.jsonValue()
  expect(samples).toContain('ReleaseSaving')
  expect(
    samples.every((value) => value === 'ReleaseSaving' || value === 'Release'),
  ).toBe(true)
  await frames.dispose()
  await hold.click()
  await page.getByRole('button', { name: 'Fail next save' }).click()
  await cell.click()
  await key('x')
  await expect(editor).toHaveValue('x')
  await key('Shift+Tab')
  await expect(cell).toHaveAttribute('aria-busy', 'true')
  await expectActive(grid, title)
  await release.click()
  await expect(cell).toHaveAttribute('aria-invalid', 'true')
  await expectOutline(cell, '--invalid')
  await expect(cell).toHaveText('Release')
  await expect(page.locator('output')).toHaveText(
    'WEB-1001, Milestone: Save failed',
  )
  await grid.focus()
  await expectActive(grid, title)
  await key('ArrowRight')
  await expect(page.getByRole('tooltip')).toContainText('Save failed')
  if (browserName === 'chromium')
    await checkComposition(page, grid, cell, editor)
  await key('ArrowDown')
  await key('F2')
  await expectActive(
    grid,
    grid.getByRole('row').nth(2).locator('[aria-colindex="3"]'),
  )
  await key('ArrowDown')
  await key('Enter')
  await editor.fill('Final')
  await outside.click()
  await expect(outside).toBeFocused()
  await expect(
    grid.getByRole('row').nth(3).locator('[aria-colindex="3"]'),
  ).toHaveText('Final')
  await expect(outside).toBeFocused()
}
