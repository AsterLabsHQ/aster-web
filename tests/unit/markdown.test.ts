import { describe, expect, it } from 'vitest'
import {
  parse,
  write,
  type Block,
  type Inline,
} from '../../packages/markdown/src/index'

import {
  UUID_A,
  UUID_B,
  text,
  codeInline,
  bold,
  italic,
  strike,
  link,
  mention,
  br,
  para,
  seen,
  faults,
  makeGenerator,
} from './markdown-trees'

function maxDepth(blocks: readonly Block[], current = 0): number {
  let deepest = current
  for (const block of blocks) {
    if (block.kind === 'quote') {
      deepest = Math.max(deepest, maxDepth(block.children, current + 1))
    } else if (block.kind === 'list') {
      for (const item of block.items)
        deepest = Math.max(deepest, maxDepth(item.children, current + 1))
    } else if (block.kind === 'paragraph' || block.kind === 'heading') {
      deepest = Math.max(deepest, maxInlineDepth(block.children, current))
    } else if (block.kind === 'table') {
      for (const row of block.rows)
        for (const cell of row)
          deepest = Math.max(deepest, maxInlineDepth(cell, current))
    }
  }
  return deepest
}

function maxInlineDepth(inlines: readonly Inline[], current: number): number {
  let deepest = current
  for (const inline of inlines) {
    if (
      inline.kind === 'bold' ||
      inline.kind === 'italic' ||
      inline.kind === 'strike' ||
      inline.kind === 'link'
    )
      deepest = Math.max(deepest, maxInlineDepth(inline.children, current + 1))
  }
  return deepest
}

function collectText(blocks: readonly Block[]): string {
  const parts: string[] = []
  function walkInlines(inlines: readonly Inline[]) {
    for (const inline of inlines) {
      if (inline.kind === 'text' || inline.kind === 'code')
        parts.push(inline.text)
      else if (inline.kind === 'mention') parts.push(inline.name)
      else if (inline.kind === 'break') parts.push('\n')
      else walkInlines(inline.children)
    }
  }
  function walkBlocks(list: readonly Block[]) {
    for (const block of list) {
      if (block.kind === 'paragraph' || block.kind === 'heading')
        walkInlines(block.children)
      else if (block.kind === 'quote') walkBlocks(block.children)
      else if (block.kind === 'list')
        for (const item of block.items) walkBlocks(item.children)
      else if (block.kind === 'code' || block.kind === 'source')
        parts.push(block.text)
      else if (block.kind === 'table')
        for (const row of block.rows) for (const cell of row) walkInlines(cell)
    }
  }
  walkBlocks(blocks)
  return parts.join('')
}

describe('parse samples', () => {
  const cases: readonly (readonly [string, string, readonly Block[]])[] = [
    ['empty string', '', []],
    ['whitespace only', '   \n\t\n  ', []],
    ['plain paragraph', 'Hello world', [para(text('Hello world'))]],
    [
      'headings 1 through 6',
      '# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six',
      [
        { kind: 'heading', level: 1, children: [text('One')] },
        { kind: 'heading', level: 2, children: [text('Two')] },
        { kind: 'heading', level: 3, children: [text('Three')] },
        { kind: 'heading', level: 4, children: [text('Four')] },
        { kind: 'heading', level: 5, children: [text('Five')] },
        { kind: 'heading', level: 6, children: [text('Six')] },
      ],
    ],
    [
      'inline marks and code',
      '**bold** *italic* ~~strike~~ `code`',
      [
        para(
          bold(text('bold')),
          text(' '),
          italic(text('italic')),
          text(' '),
          strike(text('strike')),
          text(' '),
          codeInline('code'),
        ),
      ],
    ],
    [
      'CJK-friendly bold with punctuation',
      '中文**加粗。**后面',
      [para(text('中文'), bold(text('加粗。')), text('后面'))],
    ],
    [
      'CJK-friendly emphasis with brackets',
      '请查看*「发布说明」*确认，再看**（第二版）**结果。',
      [
        para(
          text('请查看'),
          italic(text('「发布说明」')),
          text('确认，再看'),
          bold(text('（第二版）')),
          text('结果。'),
        ),
      ],
    ],
    [
      'hard line breaks',
      'line one\\\nline two  \nline three',
      [para(text('line one'), br, text('line two'), br, text('line three'))],
    ],
    [
      'nested quote',
      '> outer\n>\n> > inner',
      [
        {
          kind: 'quote',
          children: [
            para(text('outer')),
            { kind: 'quote', children: [para(text('inner'))] },
          ],
        },
      ],
    ],
    [
      'fenced code with and without language',
      '```ts\nconst x = 1\n```\n\n```\nplain\n```',
      [
        { kind: 'code', language: 'ts', text: 'const x = 1' },
        { kind: 'code', text: 'plain' },
      ],
    ],
    [
      'unordered, ordered with custom start, and task list',
      '- a\n- b\n\n3. three\n4. four\n\n- [x] done\n- [ ] open',
      [
        {
          kind: 'list',
          items: [
            { children: [para(text('a'))] },
            { children: [para(text('b'))] },
          ],
        },
        {
          kind: 'list',
          start: 3,
          items: [
            { children: [para(text('three'))] },
            { children: [para(text('four'))] },
          ],
        },
        {
          kind: 'list',
          items: [
            { checked: true, children: [para(text('done'))] },
            { checked: false, children: [para(text('open'))] },
          ],
        },
      ],
    ],
    [
      'table with alignments',
      '| Left | Center | Right | Default |\n| :--- | :---: | ---: | --- |\n| 1 | 2 | 3 | 4 |',
      [
        {
          kind: 'table',
          align: ['start', 'center', 'end', 'start'],
          rows: [
            [
              [text('Left')],
              [text('Center')],
              [text('Right')],
              [text('Default')],
            ],
            [[text('1')], [text('2')], [text('3')], [text('4')]],
          ],
        },
      ],
    ],
    ['thematic rule', '---', [{ kind: 'rule' }]],
    [
      'allowed links and bare autolinks',
      '[web](https://example.com/a_(b)) [plain](http://example.com) [mail](mailto:a@example.com) https://aster.example/docs',
      [
        para(
          link('https://example.com/a_(b)', text('web')),
          text(' '),
          link('http://example.com', text('plain')),
          text(' '),
          link('mailto:a@example.com', text('mail')),
          text(' '),
          link(
            'https://aster.example/docs',
            text('https://aster.example/docs'),
          ),
        ),
      ],
    ],
    [
      'valid canonical lowercase mention',
      `通知 [周明远](aster:member/${UUID_A}) 和 [Release agent](aster:member/${UUID_B})`,
      [
        para(
          text('通知 '),
          mention(UUID_A, '周明远'),
          text(' 和 '),
          mention(UUID_B, 'Release agent'),
        ),
      ],
    ],
    [
      'non-canonical aster addresses stay plain text',
      `[Upper](aster:member/${UUID_B.toUpperCase()}) [Bad](aster:member/not-a-uuid) [Item](aster:item/42) <aster:other/1>`,
      [
        para(
          text(
            `Upper (aster:member/${UUID_B.toUpperCase()}) Bad (aster:member/not-a-uuid) Item (aster:item/42) aster:other/1`,
          ),
        ),
      ],
    ],
    [
      'disallowed link schemes keep text and address in brackets',
      '[Run](javascript:alert(1)) [Case](JaVaScRiPt:alert(1)) [Enc](javascript&#58;alert(1)) [Data](data:text/html,<b>x</b>) [Rel](/local/path) [FTP](ftp://files.example)',
      [
        para(
          text(
            'Run (javascript:alert(1)) Case (JaVaScRiPt:alert(1)) Enc (javascript:alert(1)) Data (data:text/html,<b>x</b>) Rel (/local/path) FTP (ftp://files.example)',
          ),
        ),
      ],
    ],
    [
      'pictures become links or plain text if scheme is disallowed',
      '![Build chart](https://example.com/chart.png) ![](https://example.com/raw.png) ![Bad](javascript:alert(1))',
      [
        para(
          link('https://example.com/chart.png', text('Build chart')),
          text(' '),
          link(
            'https://example.com/raw.png',
            text('https://example.com/raw.png'),
          ),
          text(' Bad (javascript:alert(1))'),
        ),
      ],
    ],
    [
      'picture inside a link does not nest links',
      '[![Badge](https://example.com/b.png)](https://example.com)',
      [
        para(
          link(
            'https://example.com',
            text('Badge (https://example.com/b.png)'),
          ),
        ),
      ],
    ],
    [
      'reference links and reference images resolve to ordinary links',
      '[Spec][s] and ![Diagram][d] and [Evil][e]\n\n[s]: https://example.com/spec\n[d]: https://example.com/d.png\n[e]: javascript:alert(1)',
      [
        para(
          link('https://example.com/spec', text('Spec')),
          text(' and '),
          link('https://example.com/d.png', text('Diagram')),
          text(' and [Evil][e]'),
        ),
        { kind: 'source', text: '[e]: javascript:alert(1)' },
      ],
    ],
    [
      'HTML blocks become source and inline HTML becomes plain text',
      '<div onclick="alert(1)">hello</div>\n\na <script>alert(1)</script> b',
      [
        { kind: 'source', text: '<div onclick="alert(1)">hello</div>' },
        para(text('a <script>alert(1)</script> b')),
      ],
    ],
    [
      'footnotes become plain text inline and source block',
      'Note[^1]\n\n[^1]: footnote body',
      [para(text('Note[^1]')), { kind: 'source', text: '[^1]: footnote body' }],
    ],
    [
      'crossing marks',
      '**a ~~b** c~~ and ~~x **y~~ z**',
      [para(bold(text('a ~~b')), text(' c~~ and ~~x '), bold(text('y~~ z')))],
    ],
    [
      'a bare address ends where Chinese text begins',
      '见 https://a.com/docs，谢谢。还有（https://a.com/b）和https://a.com查看',
      [
        para(
          text('见 '),
          link('https://a.com/docs', text('https://a.com/docs')),
          text('，谢谢。还有（'),
          link('https://a.com/b', text('https://a.com/b')),
          text('）和'),
          link('https://a.com', text('https://a.com')),
          text('查看'),
        ),
      ],
    ],
    [
      'marks around a bare address and after a link',
      '**见 https://a.com**，好。[a](https://www.a.com)**加粗。**后面 [b](https://a.com/中文)',
      [
        para(
          bold(text('见 '), link('https://a.com', text('https://a.com'))),
          text('，好。'),
          link('https://www.a.com', text('a')),
          bold(text('加粗。')),
          text('后面 '),
          link('https://a.com/中文', text('b')),
        ),
      ],
    ],
    [
      'an address in code keeps its text',
      '`https://a.com，好`\n\n```\nhttps://a.com，好\n```',
      [
        para(codeInline('https://a.com，好')),
        { kind: 'code', text: 'https://a.com，好' },
      ],
    ],
    [
      'rows of a table get the same number of cells',
      '| a | b |\n| - | - |\n| 1 |\n| 1 | 2 | 3 |',
      [
        {
          kind: 'table',
          align: ['start', 'start', 'start'],
          rows: [
            [[text('a')], [text('b')], []],
            [[text('1')], [], []],
            [[text('1')], [text('2')], [text('3')]],
          ],
        },
      ],
    ],
    [
      'strikethrough beside Chinese signs',
      '中文~~删除。~~后面~~（旧）~~新',
      [
        para(
          text('中文'),
          strike(text('删除。')),
          text('后面'),
          strike(text('（旧）')),
          text('新'),
        ),
      ],
    ],
    [
      'ranges with a tilde are no strikethrough',
      '约 3~5 天，或 5~10 天',
      [para(text('约 3~5 天，或 5~10 天'))],
    ],
    [
      'a line break shows as one',
      '第一行\n第二行',
      [para(text('第一行'), br, text('第二行'))],
    ],
    [
      'a mark never stands inside itself or next to its twin',
      '**a __b__** `c`',
      [para(bold(text('a b')), text(' '), codeInline('c'))],
    ],
    [
      'source inside a quote loses the marks of the quote',
      '> <div>\n> a\n> </div>\n>\n> b',
      [
        {
          kind: 'quote',
          children: [
            { kind: 'source', text: '<div>\na\n</div>' },
            para(text('b')),
          ],
        },
      ],
    ],
    [
      'an unused definition stays visible',
      '[note]: https://example.com',
      [{ kind: 'source', text: '[note]: https://example.com' }],
    ],
  ]

  it.each(cases)('%s', (_name, input, expected) => {
    expect(parse(input)).toEqual(expected)
  })
})

describe('write preserves plain text ("No text is lost")', () => {
  const contractSamples = [
    '1 * 2 * 3',
    '---',
    '# not a heading',
    'C:\\temp\\*.log',
  ]

  const specials = [
    '*',
    '_',
    '~',
    '`',
    '\\',
    '[',
    ']',
    '(',
    ')',
    '<',
    '>',
    '#',
    '-',
    '+',
    '=',
    '|',
    '!',
    '&',
    '.',
    ':',
    '^',
    '"',
    "'",
  ]

  const plainSamples: readonly (readonly [string, string])[] = [
    ...contractSamples.map((s) => ['contract: ' + s, s] as const),
    // Every special character at the start of a line, middle of a word, and next to Chinese.
    ...specials.flatMap(
      (ch) =>
        [
          [`line start ${ch}`, `${ch} item`],
          [`line start triple ${ch}`, `${ch}${ch}${ch}`],
          [`middle of word ${ch}`, `foo${ch}bar${ch}baz`],
          [`next to Chinese ${ch}`, `中文${ch}测试${ch}后面`],
        ] as const,
    ),
    // Multi-character Markdown syntax hazards as plain text.
    ['ordered dot', '1. not a list'],
    ['ordered paren', '2) not a list'],
    ['heading hash', '### not a heading'],
    ['setext dash', 'line\n---'],
    ['setext eq', 'line\n==='],
    ['blockquote', '> not a quote'],
    ['fence backticks', '```ts\ncode\n```'],
    ['fence tildes', '~~~js\ncode\n~~~'],
    ['table syntax', '| a | b |\n| - | - |\n| 1 | 2 |'],
    ['html block', '<div>not html</div>'],
    ['inline html', 'a <img src=x onerror=1> b'],
    ['footnote ref', 'text[^1]'],
    ['footnote def', '[^1]: note'],
    ['reference def', '[ref]: /local'],
    ['link syntax', '[click](/local/path)'],
    ['image syntax', '![alt](/local/a.png)'],
    ['entity syntax', '&amp; &#x20; &copy;'],
    ['cjk bold syntax', '中文**不是加粗。**后面'],
    ['cjk strike syntax', '中文~~不是删除。~~后面'],
    ['indented four spaces', '    not code'],
    ['trailing backslash', 'path\\'],
    ['double backslash before star', 'a\\\\*b*'],
  ]

  it.each(plainSamples)('round-trips plain text: %s', (_label, sample) => {
    const blocks: readonly Block[] = [para(text(sample))]
    const written = write(blocks)
    expect(written.endsWith('\n')).toBe(false)
    expect(seen(parse(written))).toEqual(seen(blocks))
  })

  it('applies documented write normalizations and omits trailing newline', () => {
    expect(write([])).toBe('')
    expect(write([para()])).toBe('')
    expect(parse(write([para(), para(text('  a'), text('b  '))]))).toEqual([
      para(text('ab')),
    ])
    expect(
      parse(write([para(text('visit https://example.com/path today'))])),
    ).toEqual([
      para(
        text('visit '),
        link('https://example.com/path', text('https://example.com/path')),
        text(' today'),
      ),
    ])
  })
})

describe('write gives text that people can read', () => {
  it.each([
    '中文**加粗。**后面',
    '请看**（第二版）**结果',
    '- 一\n- 二\n\n3. x\n4. y',
    '- [x] 完成 a_b_c\n- [ ] 未完成',
    '> 引用\n>\n> - a\n>   - b',
    '| a | b |\n| - | :-: |\n| `x\\|y` | **z** |',
    `[周明远](aster:member/${UUID_A}) 你好`,
    '# a\n\ntext\n\n---\n\n```js\nx\n```',
  ])('%s', (markdown) => {
    expect(write(parse(markdown))).toBe(markdown)
  })

  it('turns a line break into a space where Markdown has none', () => {
    const children = [text('a'), br, text('b')]
    expect(write([{ kind: 'heading', level: 2, children }])).toBe('## a b')
    expect(
      write([{ kind: 'table', align: ['start'], rows: [[children]] }]),
    ).toBe('| a b |\n| - |')
  })
})

describe('random tree generator round-trip', () => {
  it.each([1, 7, 8, 12, 15, 17, 42, 1337, 2026, 99999])(
    'gives the same text (seed %i)',
    (seed) => {
      const genDoc = makeGenerator(seed)
      for (let i = 0; i < 150; i++) {
        const tree = genDoc()
        const written = write(tree)
        expect(written.endsWith('\n'), `case ${String(i)}`).toBe(false)
        const back = parse(written)
        expect(seen(back), `case ${String(i)}\n${written}`).toEqual(seen(tree))
        expect(faults(back), `case ${String(i)}\n${written}`).toEqual([])
        expect(parse(write(back)), `case ${String(i)}`).toEqual(back)
      }
    },
    // Much work on purpose. How long it takes says nothing about the result.
    60_000,
  )
})

describe('texts that a review found', () => {
  it('reads the line ends of Windows', () => {
    expect(parse('一\r\n二\r\n\r\n三')).toEqual(parse('一\n二\n\n三'))
  })
  it('writes a line break without a mark', () => {
    for (const lines of [
      '一\n二\n三',
      'Error: x\nat a (b.ts:1)',
      '一\n**二**\n`三`',
    ])
      expect(write(parse(lines))).toBe(lines)
  })
  it('keeps what looks like a block after a line break', () => {
    const lines = [
      'a',
      '- b',
      '# c',
      '> d',
      '1. e',
      '---',
      '===',
      '```',
      '    f',
    ]
    const tree = [para(...lines.flatMap((one) => [text(one), br]), text('z'))]
    expect(seen(parse(write(tree)))).toEqual(seen(tree))
  })
  it('keeps codes in code and writes Chinese text beside them', () => {
    const body = '中文**加粗。**后面和 `&#x4E2D;`\n\n```\n&#x4E2D;\n```'
    expect(write(parse(body))).toBe(body)
  })
  it.each([
    '<pre>a',
    '<!-- a',
    '<script>a',
    '<?a',
    '<style>a',
    '<!A',
    '<![CDATA[a',
  ])('does not let %s swallow the next block', (source) => {
    const next = para(text('后面'))
    expect(parse(write([{ kind: 'source', text: source }, next]))).toEqual([
      { kind: 'code', text: source },
      next,
    ])
    expect(write([{ kind: 'source', text: source }])).toBe(source)
  })
  it('puts a heading, a cell and code on one line', () => {
    const tree: Block[] = [
      { kind: 'heading', level: 1, children: [bold(text('a'), br, text('b'))] },
      {
        kind: 'table',
        align: ['start'],
        rows: [[[text('h')]], [[codeInline('a\nb')]]],
      },
    ]
    expect(parse(write(tree))).toEqual([
      { kind: 'heading', level: 1, children: [bold(text('a b'))] },
      {
        kind: 'table',
        align: ['start'],
        rows: [[[text('h')]], [[codeInline('a b')]]],
      },
    ])
  })
  it('leaves out what is empty', () => {
    for (const body of ['[]()', '#', '>', '> []()'])
      expect(parse(body)).toEqual([])
  })
  it('does not take a line of a log for an address', () => {
    expect(parse('[INFO] start\n\n[INFO]: ready')).toEqual([
      para(text('[INFO] start')),
      { kind: 'source', text: '[INFO]: ready' },
    ])
  })
  it.each([
    ['见（www.a.com）说明', 'http://www.a.com', 'www.a.com', '）说明'],
    [
      '[待处理 https://a.com/b，请看',
      'https://a.com/b',
      'https://a.com/b',
      '，请看',
    ],
    [
      '见 [https://a.com/b]，请看',
      'https://a.com/b',
      'https://a.com/b',
      ']，请看',
    ],
    [
      '见 https://a.com/b——说明',
      'https://a.com/b',
      'https://a.com/b',
      '——说明',
    ],
    [
      '见 https://a.com/b✅完成',
      'https://a.com/b',
      'https://a.com/b',
      '✅完成',
    ],
  ])('ends the address in %s', (body, href, shown, rest) => {
    const [first] = parse(body)
    const children = first?.kind === 'paragraph' ? first.children : []
    expect(children.slice(1)).toEqual([link(href, text(shown)), text(rest)])
  })
  it('keeps letters of other scripts in an address', () => {
    const href = 'https://ru.wikipedia.org/wiki/Москва'
    expect(parse(href)).toEqual([para(link(href, text(href)))])
  })
  it('keeps code after an address and a mark of byte order', () => {
    expect(parse('见 https://a.com`代码`')).toEqual([
      para(
        text('见 '),
        link('https://a.com', text('https://a.com')),
        codeInline('代码'),
      ),
    ])
    const csv = '```csv\n\uFEFFa,b\n```'
    expect(write(parse(csv))).toBe(csv)
  })
  it.each([
    '中文**已完成。**v2.4',
    '中文~~删除。~~后面',
    '中文**（第二版）**API 文档',
    'v2.4**（第二版）**中文',
  ])('writes %s without codes', (body) => {
    expect(write(parse(body))).toBe(body)
  })
  it('puts the space of a marked word outside', () => {
    expect(write([para(text('a '), bold(text('b ')), text('c'))])).toBe(
      'a **b** c',
    )
  })
  it('keeps the address of a link without a name', () => {
    expect(JSON.stringify(parse('a [\\\n](https://a.b) c'))).toContain('"link"')
  })
  it('makes a mention only from a link in the text', () => {
    const id = `aster:member/${UUID_A}`
    for (const body of [
      `![周明远](${id})`,
      `[![周明远](${id})](https://a.b)`,
      `[ ](${id})`,
    ])
      expect(JSON.stringify(parse(body))).not.toContain('mention')
  })
  it.each([
    'mailto:a@b.co?bcc=c@d.co',
    'mailto:?to=a@b.co',
    'mailto:javascript:alert(1)',
    'https:///',
    'https://:80',
    'https://bank.com@evil.com',
    'mailto:a@b?subject=x%0ABcc:c@d',
    'https://a.b/&#x09;c',
    'https://a.b/\u202Efdp',
  ])('makes no link to %s', (href) => {
    expect(JSON.stringify(parse(`[x](${href})`))).not.toContain('"link"')
  })
})

describe('long texts of real work are not hostile', () => {
  it('reads bars and rulers in code', () => {
    const lines = '>'.repeat(60) + ' 100%\n' + '- '.repeat(40)
    expect(parse('```\n' + lines + '\n```')).toEqual([
      { kind: 'code', text: lines },
    ])
  })
  it('reads a long report', () => {
    const part = '## 步骤\r\n\r\n**完成。**后面 [a](https://a.b)\r\n\r\n'
    expect(parse(part.repeat(200))).toHaveLength(400)
  })
  const log = '[10:03:11] INFO [worker-3] export *id=42* ok\n'
  it('reads a long log in code', () => {
    expect(parse('```\n' + log.repeat(330) + '```').at(0)?.kind).toBe('code')
  })
  it('reads many values in code', () => {
    const values = Array.from({ length: 500 }, (_, i) => `\`a[${String(i)}]\``)
    expect(parse(values.join(' ')).at(0)?.kind).toBe('paragraph')
  })
  it('reads a long table', () => {
    const row = '| **a** | `x[1]` | [b](https://a.com) | ~~c~~ |\n'
    const table = parse(row + '| - | - | - | - |\n' + row.repeat(300))
    expect(table.at(0)?.kind).toBe('table')
  })
})

describe('hostile bodies stay within depth and time bounds', () => {
  const hostileCases: readonly (readonly [string, string, string])[] = [
    ['8000 nested quotes', '> '.repeat(8000) + 'leaf', 'leaf'],
    ['8000 nested lists', '- '.repeat(8000) + 'leaf', 'leaf'],
    ['4000 alternating quotes and lists', '> - '.repeat(4000) + 'leaf', 'leaf'],
    [
      '100 multiline nested quotes',
      Array.from(
        { length: 100 },
        (_, i) => '> '.repeat(i + 1) + 'q' + String(i),
      ).join('\n'),
      'q99',
    ],
    [
      '2666 nested asterisks',
      '*a '.repeat(2666) + 'leaf' + ' a*'.repeat(2666),
      'leaf',
    ],
    [
      '2666 nested tildes',
      '~a '.repeat(2666) + 'leaf' + ' a~'.repeat(2666),
      'leaf',
    ],
    ['5333 mixed emphasis and strike', '*_~'.repeat(5333) + 'leaf', 'leaf'],
    [
      '1000 nested links',
      '['.repeat(1000) + 'leaf' + '](https://a.b)'.repeat(1000),
      'leaf',
    ],
    [
      '940 nested images',
      '!['.repeat(940) + 'leaf' + '](https://a.b)'.repeat(940),
      'leaf',
    ],
    [
      '1600 nested CJK bold',
      '中**'.repeat(1600) + 'leaf' + '**中'.repeat(1600),
      'leaf',
    ],
    ['16000 asterisks in text', 'a ' + '*'.repeat(16000), '*'],
    ['16000 backticks in text', 'a ' + '`'.repeat(16000), '`'],
    ['16000 backslashes', '\\'.repeat(16000), '\\'],
    [
      'one run of 5000 asterisks',
      '*'.repeat(2500) + 'a' + '*'.repeat(2500),
      'a',
    ],
    [
      'one run of 16000 underscores',
      '_'.repeat(8000) + 'a' + '_'.repeat(8000),
      'a',
    ],
    [
      'pictures at the limit in every paragraph',
      ('!['.repeat(599) + 'x' + '](a)'.repeat(599) + '\n\n').repeat(4),
      'x',
    ],
    [
      'lists that go deeper with each line',
      Array.from(
        { length: 14 },
        (_, k) => '\t'.repeat(k * 99) + '- '.repeat(199) + 'x',
      ).join('\n'),
      'x',
    ],
    ['a link below all quotes', '> '.repeat(32) + '[a](https://a.b)', 'a'],
    [
      'a list that goes one level deeper in each line',
      Array.from({ length: 125 }, (_, i) => '  '.repeat(i) + '- a').join('\n'),
      'a',
    ],
    ['emphasis that opens and never closes', '*a'.repeat(8000), '*'],
    ['emphasis that closes and never opens', 'a* '.repeat(5333), '*'],
    ['mixed emphasis', '*a_ '.repeat(4000), '_'],
    [
      'pictures below the limit in every paragraph',
      `${'!['.repeat(230)}x${'](https://a.b)'.repeat(230)}\n\n`.repeat(3),
      'x',
    ],
    [
      '16KB realistic agent report',
      (
        `## 发布检查\n\n请 [周明远](aster:member/${UUID_A}) 确认**加粗。**后面和 [文档](https://example.com/a_(b))。\n\n` +
        '- [x] 单测通过\n- [ ] 灰度观察\n\n' +
        '| 指标 | 当前 | 基线 |\n| :--- | ---: | ---: |\n| 耗时 | 12ms | 15ms |\n\n' +
        '```ts\nconst ok = true\n```\n\n'
      ).repeat(70),
      '发布检查',
    ],
  ]

  it.each(hostileCases)('%s', (_name, input, expectedFragment) => {
    const start = process.cpuUsage()
    const blocks = parse(input)
    const { user } = process.cpuUsage(start)
    expect(maxDepth(blocks)).toBeLessThanOrEqual(32)
    expect(collectText(blocks)).toContain(expectedFragment)
    // Time on the processor, so waiting behind other programs does not count.
    expect(user / 1000).toBeLessThan(1500)
  })
})
