import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const composerPictures = [
  'rest',
  'written',
  'people',
  'bar',
  'link',
  'correction',
  'limit',
  'narrow',
] as const
type Story = 'rest' | 'written' | 'selected' | 'limit' | 'feed'

const textOf = (page: Page) => page.locator('[data-composer-text]')
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

// The same words are also there for screen readers.
const note = (page: Page, text: string | RegExp) =>
  page.locator('p').filter({ hasText: text })

async function open(
  page: Page,
  book: string,
  story: Story,
  theme?: string,
  density?: string,
  locale?: string,
) {
  const id = 'comment-composer--' + story
  const root = await openForm(page, book, id, theme, density, locale)
  const text = textOf(page).last()
  await expect(text).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return { root, text }
}

async function selectAll(page: Page, text: Locator) {
  await text.click()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(page.getByRole('toolbar')).toBeVisible()
}

async function paste(text: Locator, data: Readonly<Record<string, string>>) {
  await text.evaluate((el, entries) => {
    const clipboardData = new DataTransfer()
    for (const [type, value] of Object.entries(entries))
      clipboardData.setData(type, value)
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    // Firefox leaves the data out of an event that a page makes.
    Object.defineProperty(event, 'clipboardData', { value: clipboardData })
    el.dispatchEvent(event)
  }, data)
}

export async function composerPicture(
  page: Page,
  book: string,
  state: (typeof composerPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const width = state === 'narrow' ? 320 : 480
  const height = state === 'people' || state === 'correction' ? 400 : 320
  await page.setViewportSize({ width, height })
  const stories = {
    rest: 'rest',
    written: 'written',
    people: 'rest',
    bar: 'selected',
    link: 'selected',
    correction: 'feed',
    limit: 'limit',
    narrow: 'written',
  } as const
  const story = stories[state]
  const { root, text } = await open(page, book, story, theme, density, locale)
  await ready?.(root)
  if (state === 'people') {
    await text.click()
    await page.keyboard.type('@')
    await expect(page.getByRole('listbox')).toBeVisible()
  }
  if (state === 'bar' || state === 'link') await selectAll(page, text)
  if (state === 'link') {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('toolbar').getByRole('textbox')).toBeFocused()
  }
  if (state === 'correction') await correct(page)
  await page.mouse.move(0, 0)
  await ready?.(root)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  // The caret blinks.
  await page.evaluate(() => {
    document.documentElement.style.caretColor = 'transparent'
  })
  return root
}

async function correct(page: Page) {
  const card = page.locator('[data-activity-comment]').first()
  await card.hover()
  await card.locator('[data-activity-menu] button').click()
  await page.getByRole('menuitem').click()
  const text = textOf(page).first()
  await expect(text).toBeFocused()
  return { card, text }
}

async function formats(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  await text.click()
  await page.keyboard.type('Plain **bold** and `code` 3*4*5')
  await page.keyboard.press('Enter')
  await page.keyboard.type('中文**加粗**后面*斜体*，~~删除~~。')
  await page.keyboard.press('Enter')
  await page.keyboard.type(
    '见https://aster.example/a，再看 www.aster.example now',
  )
  await page.keyboard.press('Enter')
  await page.keyboard.type('- one')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('inner')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('line')
  await expect(text.locator('strong')).toHaveText(['bold', '加粗'])
  await expect(text.locator('em')).toHaveText(['斜体'])
  await expect(text.locator('s')).toHaveText(['删除'])
  await expect(text.locator('code')).toHaveText(['code'])
  const links = text.getByRole('link')
  await expect(links).toHaveText([
    'https://aster.example/a',
    'www.aster.example',
  ])
  await expect(text.locator('li li')).toHaveText('innerline')
  await expect(text.locator('p').first()).toHaveText(
    'Plain bold and code 3*4*5',
  )
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(text).toHaveText('')
  await expect(text).toBeFocused()
  const sent = page.locator('[data-text-list]').first()
  await expect(sent.locator('li')).toHaveCount(2)
  await expect(page.getByRole('link')).toHaveCount(2)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(text).toHaveText('')
}

// The same text must look the same before and after sending.
async function same(page: Page, book: string) {
  await page.setViewportSize({ width: 480, height: 1200 })
  const { text } = await open(page, book, 'written')
  const looks = (part: Locator) =>
    part.evaluate((el) =>
      [...el.querySelectorAll('p, strong, em, s, del, a, li, blockquote, pre')]
        .filter((one) => !one.closest('label'))
        .map((one) => {
          const css = getComputedStyle(one)
          const words = one.cloneNode(true)
          if (words instanceof Element)
            for (const hidden of words.querySelectorAll('label, .sr-only'))
              hidden.remove()
          return {
            text: words.textContent,
            font: [css.fontFamily, css.fontSize, css.fontWeight, css.fontStyle],
            line: css.lineHeight,
            color: css.color,
            decoration: css.textDecorationLine,
            height: Math.round(one.getBoundingClientRect().height),
          }
        }),
    )
  const written = await looks(text)
  await button(page, 'Post comment').click()
  const sent = page.locator('blockquote').last().locator('..')
  await expect(sent).toBeVisible()
  await expect(text).toBeFocused()
  await sent.evaluate((el) => {
    // The frame of the editor leaves less room.
    el.style.width = '352px'
  })
  expect(await looks(sent)).toEqual(written)
}

async function people(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  const list = page.getByRole('listbox', { name: 'Mention someone' })
  const options = list.getByRole('option')
  await text.click()
  await page.keyboard.type('ops@example.com')
  await expect(list).toBeHidden()
  await page.keyboard.type(' @')
  await expect(options).toHaveCount(5)
  await expect(list.getByRole('group')).toHaveCount(2)
  const active = async (name: string) => {
    const option = options.filter({ hasText: name })
    await expect(option).toHaveAttribute('aria-selected', 'true')
    await expect(text).toHaveAttribute(
      'aria-activedescendant',
      (await option.getAttribute('id')) ?? '',
    )
  }
  await active('Maya Patel')
  await page.keyboard.press('ArrowUp')
  await active('Release agent')
  await page.keyboard.press('ArrowDown')
  await active('Maya Patel')
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await page.keyboard.type('m')
  await expect(list).toBeHidden()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('@le')
  await expect(options).toHaveCount(2)
  await active('Jamie Lewis')
  await page.keyboard.type('a')
  await expect(options).toHaveCount(1)
  await active('Release agent')
  await page.keyboard.press('Enter')
  await expect(text).toHaveText('ops@example.com @Release agent ')
  await expect(note(page, 'Release agent will start')).toBeVisible()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await expect(text).toHaveText('ops@example.com ')
  await page.keyboard.type('中文@')
  await options.filter({ hasText: 'Olivia Tran' }).click()
  await expect(text).toHaveText('ops@example.com 中文@Olivia Tran ')
  await expect(text).toBeFocused()
  await page.keyboard.type('@nobody')
  await expect(note(page, 'No one has this name.')).toBeVisible()
  await page.keyboard.type(' here')
  await expect(note(page, 'No one has this name.')).toBeHidden()
}

async function bar(page: Page, book: string) {
  const { text } = await open(page, book, 'selected')
  const tools = page.getByRole('toolbar', { name: 'Text formats' })
  const tool = (name: string) =>
    tools.getByRole('button', { name, exact: true })
  await selectAll(page, text)
  await tool('Bold').click()
  await expect(tool('Bold')).toHaveAttribute('aria-pressed', 'true')
  await expect(text).toBeFocused()
  await page.keyboard.press('Alt+F10')
  await expect(tool('Bold')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(tool('Italic')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(text.locator('em strong, strong em')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(text).toBeFocused()
  await expect(tools).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tools).toBeHidden()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.keyboard.type('second')
  await selectAll(page, text)
  await tool('Code block').click()
  await expect(text.locator('pre')).toHaveCount(1)
  await expect(tools.getByRole('button')).toHaveCount(1)
  await tool('Code block').click()
  await expect(text.locator('pre')).toHaveCount(0)
  await expect(text).toContainText('second')
}

async function link(page: Page, book: string) {
  const { text } = await open(page, book, 'selected')
  const field = page.getByRole('textbox', { name: 'Link' })
  await selectAll(page, text)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(field).toBeFocused()
  await page.keyboard.type('javascript:alert(1)')
  await page.keyboard.press('Enter')
  await expect(field).toHaveAccessibleDescription(
    'Enter a web or mail address.',
  )
  await field.fill('aster.example/plan')
  await page.keyboard.press('Enter')
  await expect(field).toBeHidden()
  await expect(text).toBeFocused()
  const shown = text.getByRole('link')
  await expect(shown).toHaveAttribute('href', 'https://aster.example/plan')
  await selectAll(page, text)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(field).toHaveValue('https://aster.example/plan')
  await page.keyboard.press('Escape')
  await expect(text).toBeFocused()
  await page.keyboard.press('ControlOrMeta+k')
  await field.fill('')
  await button(page, 'Apply link').click()
  await expect(shown).toHaveCount(0)
  await selectAll(page, text)
  await paste(text, { 'text/plain': 'https://aster.example/pasted' })
  await expect(shown).toHaveText('Hidden columns must stay out of the file.')
}

async function pasting(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  await text.click()
  await paste(text, {
    'text/plain':
      '# Title\n\n- [x] done **now**\n\n---\n\n| a | b |\n| - | - |\n| 1 | 2 |',
  })
  await expect(text.locator('p strong').first()).toHaveText('Title')
  await expect(text.getByRole('checkbox')).toBeChecked()
  await expect(text.locator('table')).toHaveCount(1)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await paste(text, {
    'text/plain': 'x',
    'text/html':
      '<h1>Head</h1><p style="color:red">Red <b>bold</b> <a href="javascript:alert(1)">bad</a> <a href="https://aster.example">good</a><img src="https://tracker.example/a.png"></p>',
  })
  await expect(text).toContainText('Red bold bad good')
  await expect(text.locator('img:not(.ProseMirror-separator)')).toHaveCount(0)
  await expect(text.getByRole('link')).toHaveText(['good'])
  await expect(text.locator('[style*="red"]')).toHaveCount(0)
}

async function pastingParts(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  const requests: string[] = []
  page.on('request', (request) => {
    requests.push(request.url())
  })
  const empty = async () => {
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await expect(text).toHaveText('')
  }
  await text.click()
  await paste(text, {
    'text/plain': 'x',
    'text/html':
      '<table><tr><td>ab</td><td>1</td></tr><tr><td>cd</td><td>2</td></tr></table>' +
      '<a href="https://aster.example" class="fixed inset-0" target="_self" rel="opener" title="t">go</a>' +
      '<img src="https://tracker.example/a.png"><span class="sr-only">Hidden</span>',
  })
  await expect(text.locator('th, td')).toHaveText(['ab', '1', 'cd', '2'])
  const link = text.getByRole('link')
  await expect(link).toHaveText('go')
  for (const name of ['class', 'target', 'rel', 'title'])
    await expect(link).not.toHaveAttribute(name)
  await expect(text).not.toContainText('Hidden')
  await empty()
  await paste(text, {
    'text/plain': 'x',
    'text/html':
      '<b style="font-weight:normal"><h2>Plan</h2><p>thin <span style="font-weight:500">medium</span> <span style="font-weight:700">bold</span></p></b>',
  })
  await expect(text.locator('strong')).toHaveText(['Plan', 'bold'])
  await empty()
  await paste(text, { 'text/plain': '1. **bold**\n2. `code`' })
  await expect(text.locator('ol strong')).toHaveText('bold')
  await expect(text.locator('ol code')).toHaveText('code')
  await empty()
  await page.keyboard.type('See ')
  await paste(text, {
    'text/plain': 'myVar',
    'vscode-editor-data': '{"mode":"typescript"}',
  })
  await expect(text.locator('p')).toHaveText('See myVar')
  await empty()
  await page.keyboard.type('``` ')
  await paste(text, { 'text/plain': '1. **a**\n2. b' })
  await expect(text.locator('pre')).toHaveText('1. **a**\n2. b')
  const stopped = await text.evaluate((el) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['x'], 'x.png', { type: 'image/png' }))
    const { x, y } = el.getBoundingClientRect()
    const event = new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      clientX: x + 20,
      clientY: y + 20,
    })
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    el.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(stopped).toBe(true)
  expect(requests.filter((url) => url.includes('tracker'))).toEqual([])
}

async function signs(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  await text.click()
  const lines = ['1 * 2 * 3', 'a ** b ** c', 'a ~~ b ~~ c', 'a _ b _ c']
  for (const line of lines) {
    await page.keyboard.type(line)
    await page.keyboard.press('Enter')
  }
  await page.keyboard.type('“**加粗**” (**bold**) 见https://aster.example/a')
  await page.keyboard.press('Enter')
  await page.keyboard.type('www.aster.example')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('next')
  await expect(text.locator('p')).toHaveText([
    ...lines,
    '“加粗” (bold) 见https://aster.example/a',
    'www.aster.examplenext',
  ])
  await expect(text.locator('em, s')).toHaveCount(0)
  await expect(text.locator('strong')).toHaveText(['加粗', 'bold'])
  await expect(text.getByRole('link')).toHaveText([
    'https://aster.example/a',
    'www.aster.example',
  ])
  await page.keyboard.press('Enter')
  await page.keyboard.type('- plain')
  await page.keyboard.press('Enter')
  await page.keyboard.type('[x] done')
  await expect(text.getByRole('checkbox')).toBeChecked()
  await expect(text.locator('li p')).toHaveText(['plain', 'done'])
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(text).not.toBeFocused()
}

async function cancelling(page: Page, book: string) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await open(page, book, 'feed')
  const { card } = await correct(page)
  const save = button(page, 'Save')
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.keyboard.type(' oops')
  await button(page, 'Cancel').click()
  await expect(save).toBeHidden()
  // The text that was still on its way would open the correction again.
  await page.clock.runFor(400)
  await expect(save).toBeHidden()
  await expect(card).not.toContainText('oops')
  await page.clock.resume()
  await correct(page)
  await save.click()
  await expect(save).toBeHidden()
  await expect(card).not.toContainText('Edited')
}

async function barPlace(page: Page, book: string) {
  await page.setViewportSize({ width: 320, height: 480 })
  const { text } = await open(page, book, 'limit')
  const tools = page.getByRole('toolbar')
  await selectAll(page, text)
  await expect(tools).toBeInViewport({ ratio: 1 })
  await expect(tools.getByRole('button').last()).toBeInViewport({ ratio: 1 })
  await openForm(page, book, 'comment-composer--selected')
  await selectAll(page, text)
  await page.keyboard.press('Alt+F10')
  const code = tools.getByRole('button', { name: 'Code block' })
  await page.keyboard.press('ArrowLeft')
  await expect(code).toBeFocused()
  for (const count of [1, 10]) {
    await page.keyboard.press('Enter')
    await expect(tools.getByRole('button')).toHaveCount(count)
    await expect(code).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(text).toBeFocused()
}

async function correction(page: Page, book: string) {
  await open(page, book, 'feed')
  const first = await correct(page)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Save')).toBeHidden()
  const { card, text } = await correct(page)
  await page.keyboard.type(' Done')
  await page.keyboard.press('Escape')
  await expect(text).toContainText('tomorrow. Done')
  await expect(text.locator('table')).toHaveCount(1)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(button(page, 'Save')).toBeHidden()
  await expect(first.card).toContainText('tomorrow. Done')
  await expect(card.locator('table')).toHaveCount(1)
  await expect(card).toContainText('Edited')
  await expect(card.getByText('Check of v2.4')).toBeVisible()
}

async function limit(page: Page, book: string) {
  const { text } = await open(page, book, 'limit')
  const send = button(page, 'Post comment')
  await expect(page.getByText(/^\d+ bytes left$/)).toBeVisible()
  await expect(send).toBeEnabled()
  await text.click()
  await paste(text, { 'text/plain': '字'.repeat(100) })
  await expect(page.getByText(/^\d+ bytes too long$/)).toBeVisible()
  await expect(send).toBeDisabled()
  await expect(text).toHaveAttribute('aria-invalid', 'true')
  await expect(text).toHaveAccessibleDescription(/bytes too long$/)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(text).not.toHaveText('')
}

async function composing(page: Page, book: string) {
  const { text } = await open(page, book, 'rest')
  await text.click()
  await page.keyboard.type('Hello')
  await text.evaluate((el) => {
    el.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
    el.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await expect(text).toHaveText('Hello')
}

// Safari sends the key that ended the composition with the code 229.
async function confirming(page: Page, book: string) {
  const { text } = await open(page, book, 'selected')
  const confirm = (part: Locator, key: string) =>
    part.evaluate((el, name) => {
      const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
      })
      Object.defineProperty(event, 'keyCode', { value: 229 })
      el.dispatchEvent(event)
    }, key)
  await selectAll(page, text)
  await page.keyboard.press('ControlOrMeta+k')
  const field = page.getByRole('textbox', { name: 'Link' })
  await field.fill('zhongwen')
  await confirm(field, 'Enter')
  await confirm(field, 'Escape')
  await expect(field).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type(' @')
  await expect(text).toHaveRole('combobox')
  await confirm(text, 'Enter')
  await expect(page.getByRole('listbox')).toBeVisible()
  await expect(text.locator('[data-mention]')).toHaveCount(0)
}

const chunk = /\/composer-editor-[^/]*\.js$/

async function loading(page: Page, book: string) {
  let release: (() => void) | undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(chunk, async (route) => {
    await held
    await route.continue()
  })
  await openForm(page, book, 'comment-composer--rest')
  await page.getByRole('button', { name: /^Comment or @/ }).click()
  await expect(page.getByText('Loading the editor…')).toBeAttached()
  release?.()
  await expect(textOf(page)).toBeFocused()
}

async function passing(page: Page, book: string) {
  let release: (() => void) | undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(chunk, async (route) => {
    await held
    await route.continue()
  })
  await openForm(page, book, 'comment-composer--rest')
  const start = page.getByRole('button', { name: /^Comment or @/ })
  await start.focus()
  await start.blur()
  release?.()
  await expect(textOf(page)).toBeVisible()
  await expect(textOf(page)).not.toBeFocused()
}

async function failing(page: Page, book: string) {
  await page.route(chunk, (route) => route.abort())
  await openForm(page, book, 'comment-composer--rest')
  await expect(note(page, 'The editor could not be loaded.')).toBeVisible()
  await page.unroute(chunk)
  await button(page, 'Try again').click()
  await expect(textOf(page)).toBeFocused()
}

async function failingCorrection(page: Page, book: string) {
  await page.route(chunk, (route) => route.abort())
  await openForm(page, book, 'comment-composer--feed')
  const card = page.locator('[data-activity-comment]').first()
  await card.hover()
  await card.locator('[data-activity-menu] button').click()
  await page.getByRole('menuitem').click()
  await expect(card).toContainText('The editor could not be loaded.')
  await expect(card).toContainText('Hidden columns stay out of the file.')
  await expect(button(page, 'Save')).toBeDisabled()
  await button(page, 'Cancel').click()
  await expect(card).not.toContainText('could not be loaded')

  // Somebody is on the frame when the loading fails, and leaves it for the retry.
  await page.unroute(chunk)
  let fail: (() => void) | undefined
  const held = new Promise<void>((resolve) => {
    fail = resolve
  })
  await page.route(chunk, async (route) => {
    await held
    await route.abort()
  })
  await card.hover()
  await card.locator('[data-activity-menu] button').click()
  await page.getByRole('menuitem').click()
  await expect(page.getByText('Loading the editor…')).toBeAttached()
  await card.locator('[data-composer-start] button').focus()
  fail?.()
  await expect(card).toContainText('The editor could not be loaded.')
  await page.unroute(chunk)
  await card.getByRole('button', { name: 'Try again' }).click()
  await expect(textOf(page)).toBeFocused()
}

export const composerFlows = {
  formats,
  same,
  people,
  bar,
  link,
  pasting,
  pastingParts,
  signs,
  cancelling,
  barPlace,
  correction,
  limit,
  composing,
  confirming,
  loading,
  passing,
  failing,
  failingCorrection,
}
