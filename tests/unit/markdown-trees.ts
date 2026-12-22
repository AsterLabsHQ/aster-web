import type { Block, Inline, ListItem } from '../../packages/markdown/src/index'

export const UUID_A = '00000000-0000-4000-8000-000000000001'
export const UUID_B = '123e4567-e89b-42d3-a456-426614174000'
export const UUID_C = 'abcdef01-2345-4678-9abc-def012345678'

export const text = (value: string): Inline => ({ kind: 'text', text: value })
export const codeInline = (value: string): Inline => ({
  kind: 'code',
  text: value,
})
export const bold = (...children: Inline[]): Inline => ({
  kind: 'bold',
  children,
})
export const italic = (...children: Inline[]): Inline => ({
  kind: 'italic',
  children,
})
export const strike = (...children: Inline[]): Inline => ({
  kind: 'strike',
  children,
})
export const link = (href: string, ...children: Inline[]): Inline => ({
  kind: 'link',
  href,
  children,
})
export const mention = (memberId: string, name: string): Inline => ({
  kind: 'mention',
  memberId,
  name,
})
export const br: Inline = { kind: 'break' }
export const para = (...children: Inline[]): Block => ({
  kind: 'paragraph',
  children,
})

// What a reader sees: pieces of text, each with its marks. Which mark stands
// inside which does not matter.
function runs(inlines: readonly Inline[]) {
  const all: { text: string; look: string }[] = []
  function add(piece: string, look: string) {
    const last = all.at(-1)
    if (last?.look === look && !look.startsWith('@')) last.text += piece
    else if (piece !== '') all.push({ text: piece, look })
  }
  function walk(list: readonly Inline[], marks: readonly string[]) {
    const look = [...new Set(marks)].sort().join(' ')
    // Nobody sees whether a space is bold.
    const space = look
      .replace(/\b(bold|italic)\b/g, '')
      .trim()
      .replace(/ +/g, ' ')
    for (const inline of list) {
      if (inline.kind === 'text')
        for (const piece of inline.text.split(/(\s+)/))
          add(piece, /^\s/.test(piece) ? space : look)
      else if (inline.kind === 'break') add('\n', '')
      else if (inline.kind === 'code') add(inline.text, `\`${look}`)
      else if (inline.kind === 'mention')
        add(inline.name, `@${inline.memberId} ${look}`)
      else
        walk(inline.children, [
          ...marks,
          inline.kind === 'link' ? inline.href : inline.kind,
        ])
    }
  }
  walk(inlines, [])
  // Spaces and line breaks at the ends of a paragraph go away.
  for (const [at, space] of [
    [0, /^\s+/],
    [-1, /\s+$/],
  ] as const) {
    for (let end = all.at(at); end?.look === ''; end = all.at(at)) {
      end.text = end.text.replace(space, '')
      if (end.text !== '') break
      all.splice(at, 1)
    }
  }
  return all
}

export function seen(blocks: readonly Block[]): unknown[] {
  return blocks.flatMap((block): unknown[] => {
    switch (block.kind) {
      case 'paragraph':
      case 'heading': {
        const children = runs(block.children)
        return children.length > 0 ? [{ ...block, children }] : []
      }
      case 'quote': {
        const children = seen(block.children)
        return children.length > 0 ? [{ ...block, children }] : []
      }
      case 'list':
        return [
          {
            ...block,
            // Only a paragraph with text can carry the box of a task.
            items: block.items.map(({ checked, children }) => {
              const inner = seen(children)
              const task = children.find((child) => seen([child]).length > 0)
              return task?.kind === 'paragraph' && checked !== undefined
                ? { checked, children: inner }
                : { children: inner }
            }),
          },
        ]
      case 'table':
        return [{ ...block, rows: block.rows.map((row) => row.map(runs)) }]
      case 'code':
      case 'rule':
      case 'source':
        return [block]
    }
  })
}

// `seen` cannot tell two trees with one look apart. These are the rules that
// leave one tree for one look.
export function faults(blocks: readonly Block[]): string[] {
  function inside(list: readonly Inline[], outer: readonly string[]): string[] {
    return list.flatMap((inline, index) => {
      const { kind } = inline
      const found =
        'children' in inline ? inside(inline.children, [...outer, kind]) : []
      if (
        list.at(index + 1)?.kind === kind &&
        !['break', 'link', 'mention'].includes(kind)
      )
        found.push('two neighbors of ' + kind)
      if (outer.includes(kind) && kind !== 'text')
        found.push(kind + ' in itself')
      if (outer.includes('link') && kind === 'mention')
        found.push('mention in link')
      if ('children' in inline && inline.children.length === 0)
        found.push('empty ' + kind)
      if (
        'text' in inline &&
        (inline.text === '' || /[\r\n]/.test(inline.text))
      )
        found.push('empty or broken ' + kind)
      return found
    })
  }
  return blocks.flatMap((block) => {
    if (block.kind === 'paragraph' || block.kind === 'heading')
      return block.children.length > 0
        ? inside(block.children, [])
        : ['empty ' + block.kind]
    if (block.kind === 'quote')
      return block.children.length > 0
        ? faults(block.children)
        : ['empty quote']
    if (block.kind === 'list')
      return block.items.flatMap((item) => faults(item.children))
    if (block.kind === 'table')
      return block.rows.flat().flatMap((cell) => inside(cell, []))
    return []
  })
}

function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeGenerator(seed: number) {
  const next = mulberry32(seed)
  const int = (max: number) => Math.floor(next() * max)
  const pick = <T>(items: readonly T[]): T => items[int(items.length)] as T
  const chance = (p: number) => next() < p

  const atoms = [
    'a',
    'word',
    '123',
    '中文',
    '加粗',
    '周明远',
    '。',
    '，',
    '（',
    '）',
    '「',
    '」',
    '！',
    ' ',
    '  ',
    '.',
    ',',
    '!',
    '?',
    ':',
    ';',
    '*',
    '**',
    '_',
    '__',
    '~',
    '~~',
    '`',
    '``',
    '\\',
    '[',
    ']',
    '(',
    ')',
    '<',
    '>',
    '#',
    '-',
    '---',
    '+',
    '=',
    '===',
    '|',
    '&',
    '&amp;',
    '1. ',
    '2) ',
    '# ',
    '> ',
    '- ',
    'C:\\temp\\*.log',
    '1 * 2 * 3',
    '[^1]',
    '<div>',
  ]

  const codeSamples = [
    'x',
    'a`b',
    'a``b',
    '`lead',
    'trail`',
    '`both`',
    ' ',
    '  ',
    ' padded ',
    'a|b',
    '中文`代码`',
    'a * b_c ~ d',
    '\\n\\t',
  ]

  const urls = [
    'https://example.com',
    'http://example.com/a/b?x=1&y=2',
    'https://en.wikipedia.org/wiki/Foo_(bar)',
    'https://example.com/nested_(a_(b))',
    'https://example.com/unbalanced)paren(here',
    'https://example.com/arr[0][1]',
    'https://example.com/path with spaces/doc',
    'https://example.com/中文/路径_(1)',
    'mailto:team@example.com',
    'mailto:ops+alerts@example.com?subject=v2',
  ]

  const memberIds = [UUID_A, UUID_B, UUID_C]
  const memberNames = [
    '周明远',
    'Maya Patel',
    'Release agent',
    'a*b_c',
    'name [ops]',
    '陈佳宁（研发）',
    'back\\slash',
  ]

  const codeBlocks = [
    '',
    'const x = 1',
    'line 1\nline 2\n',
    '```ts\nnested fence\n```',
    '````\nfour ticks\n````',
    '~~~\ntildes\n~~~',
    '> not a quote\n- not a list',
    '中文注释\n  indented',
  ]

  const languages = [undefined, 'ts', 'bash', 'json', 'sql', 'c++']
  const aligns: readonly ('start' | 'center' | 'end')[] = [
    'start',
    'center',
    'end',
  ]
  const sourceBlocks = [
    '<div>raw block</div>',
    '<!-- comment -->',
    '[^1]: footnote text',
  ]

  function genText(inTable: boolean): string {
    const count = 1 + int(4)
    let out = ''
    for (let i = 0; i < count; i++) {
      let part = pick(atoms)
      if (inTable) part = part.replaceAll('\n', ' ')
      out += part
    }
    return out
  }

  function genInlines(
    depth: number,
    opts: { inLink: boolean; allowBreak: boolean; inTable: boolean },
    minCount = 1,
  ): Inline[] {
    const count = minCount + int(4)
    const list: Inline[] = []
    for (let i = 0; i < count; i++) {
      const roll = int(12)
      if (roll < 4 || depth >= 4) {
        list.push(text(genText(opts.inTable)))
      } else if (roll === 4) {
        let value = pick(codeSamples)
        if (opts.inTable) value = value.replaceAll('\\|', '|')
        list.push(codeInline(value))
      } else if (roll === 5 && opts.allowBreak) {
        list.push(br)
      } else if (roll === 6) {
        list.push(bold(...genInlines(depth + 1, { ...opts }, 1)))
      } else if (roll === 7) {
        list.push(italic(...genInlines(depth + 1, { ...opts }, 1)))
      } else if (roll === 8) {
        list.push(strike(...genInlines(depth + 1, { ...opts }, 1)))
      } else if (roll === 9 && !opts.inLink) {
        list.push(
          link(
            pick(urls),
            ...genInlines(depth + 1, { ...opts, inLink: true }, 1),
          ),
        )
      } else if (roll === 10 && !opts.inLink) {
        list.push(mention(pick(memberIds), pick(memberNames)))
      } else {
        // Force hard boundary: CJK / special / space right next to a mark.
        const markKind = pick(['bold', 'italic', 'strike'] as const)
        const edgeL = pick([' ', '。', '（', '.', '*', '_', '~', '中文', ''])
        const edgeR = pick([' ', '。', '）', '.', '*', '_', '~', '后面', ''])
        const body = edgeL + pick(['文本', 'abc', 'a.b', '加粗']) + edgeR
        list.push(
          text(pick(['中文', 'a', '。', '*', '_', '~', ' '])),
          { kind: markKind, children: [text(body)] },
          text(pick(['后面', 'b', '。', '*', '_', '~', ' '])),
        )
      }
    }
    return list
  }

  function genBlock(depth: number): Block {
    const roll = depth >= 3 ? int(5) : int(10)
    if (roll < 2) {
      return para(
        ...genInlines(0, { inLink: false, allowBreak: true, inTable: false }),
      )
    }
    if (roll === 2) {
      const level = (1 + int(6)) as 1 | 2 | 3 | 4 | 5 | 6
      return {
        kind: 'heading',
        level,
        children: genInlines(0, {
          inLink: false,
          allowBreak: false,
          inTable: false,
        }),
      }
    }
    if (roll === 3) {
      const language = pick(languages)
      const value = pick(codeBlocks)
      return language !== undefined
        ? { kind: 'code', language, text: value }
        : { kind: 'code', text: value }
    }
    if (roll === 4) {
      return { kind: 'rule' }
    }
    if (roll === 5) {
      const cols = 1 + int(3)
      const rowsCount = 1 + int(3)
      const align = Array.from({ length: cols }, () => pick(aligns))
      const rows = Array.from({ length: rowsCount }, () =>
        Array.from({ length: cols }, () =>
          genInlines(0, { inLink: false, allowBreak: false, inTable: true }, 1),
        ),
      )
      return { kind: 'table', align, rows }
    }
    if (roll === 6) {
      const childCount = 1 + int(2)
      return {
        kind: 'quote',
        children: Array.from({ length: childCount }, () => genBlock(depth + 1)),
      }
    }
    if (roll === 7 || roll === 8) {
      const ordered = chance(0.5)
      const task = !ordered && chance(0.4)
      const itemCount = 1 + int(3)
      const items: ListItem[] = Array.from({ length: itemCount }, () => {
        const first = para(
          ...genInlines(0, {
            inLink: false,
            allowBreak: true,
            inTable: false,
          }),
        )
        const extra = depth < 3 && chance(0.45) ? [genBlock(depth + 1)] : []
        const children =
          task || chance(0.6) ? [first, ...extra] : [genBlock(depth + 1)]
        return task ? { checked: chance(0.5), children } : { children }
      })
      if (ordered) {
        const start = pick([0, 1, 2, 3, 10, 99])
        return { kind: 'list', start, items }
      }
      return { kind: 'list', items }
    }
    return { kind: 'source', text: pick(sourceBlocks) }
  }

  return function genDoc(): Block[] {
    const count = 1 + int(4)
    return Array.from({ length: count }, () => genBlock(0))
  }
}
