import {
  CodeBlock,
  InlineCode,
  Mention,
  SourceBlock,
  TextBody,
  TextBreak,
  TextHeading,
  TextItem,
  TextLink,
  TextList,
  TextMark,
  TextQuote,
  TextRule,
  TextTable,
} from '@aster/ui'
import { Fragment, type ReactNode } from 'react'
import { parse } from './parse'
import type { Block, Inline, MarkdownTextProps } from './types'

type Resolve = MarkdownTextProps['mention']
type Labels = MarkdownTextProps['labels']

function inlines(list: readonly Inline[], mention: Resolve): ReactNode {
  function show(inline: Inline) {
    switch (inline.kind) {
      case 'text':
        return inline.text
      case 'break':
        return <TextBreak />
      case 'code':
        return <InlineCode text={inline.text} />
      case 'bold':
      case 'italic':
      case 'strike':
        return (
          <TextMark kind={inline.kind}>
            {inlines(inline.children, mention)}
          </TextMark>
        )
      case 'link':
        return (
          <TextLink href={inline.href}>
            {inlines(inline.children, mention)}
          </TextLink>
        )
      case 'mention': {
        const member = mention(inline.memberId)
        // Anybody can type a link with a made-up id and name.
        if (!member) return '@' + inline.name
        return <Mention name={member.name} agent={member.agent} />
      }
    }
  }
  return list.map((inline, index) => (
    <Fragment key={index}>{show(inline)}</Fragment>
  ))
}

type Level = 4 | 5 | 6

// The level on the page for each level in the text. The highest one comes first.
function levelsBelow(
  title: MarkdownTextProps['title'],
  blocks: readonly Block[],
): ReadonlyMap<number, Level> {
  if (title === undefined) return new Map()
  const found = new Set<number>()
  function visit(list: readonly Block[]) {
    for (const block of list)
      if (block.kind === 'heading') found.add(block.level)
      else if (block.kind === 'quote') visit(block.children)
      else if (block.kind === 'list')
        for (const { children } of block.items) visit(children)
  }
  visit(blocks)
  const levels = [...found].sort((a, b) => a - b)
  return new Map(
    levels.map((level, at) => [level, at === 0 ? 4 : at === 1 ? 5 : 6]),
  )
}

function Blocks({
  list,
  mention,
  labels,
  levels,
}: {
  readonly list: readonly Block[]
  readonly mention: Resolve
  readonly labels: Labels
  readonly levels: ReadonlyMap<number, Level>
}) {
  function nested(children: readonly Block[]) {
    return (
      <Blocks
        list={children}
        mention={mention}
        labels={labels}
        levels={levels}
      />
    )
  }
  function show(block: Block) {
    switch (block.kind) {
      case 'paragraph':
        return <p>{inlines(block.children, mention)}</p>
      case 'heading':
        return (
          <TextHeading level={levels.get(block.level)}>
            {inlines(block.children, mention)}
          </TextHeading>
        )
      case 'quote':
        return <TextQuote>{nested(block.children)}</TextQuote>
      case 'code':
        return <CodeBlock label={labels.code} text={block.text} />
      case 'list':
        return (
          <TextList
            start={block.start}
            tasks={block.items.every(({ checked }) => checked !== undefined)}
          >
            {block.items.map(({ checked, children }, index) => (
              <TextItem
                key={index}
                done={checked}
                label={checked === true ? labels.done : labels.open}
              >
                {nested(children)}
              </TextItem>
            ))}
          </TextList>
        )
      case 'table':
        return (
          <TextTable
            label={labels.table}
            align={block.align}
            rows={block.rows.map((row) =>
              row.map((cell) => inlines(cell, mention)),
            )}
          />
        )
      case 'rule':
        return <TextRule />
      case 'source':
        return <SourceBlock text={block.text} />
    }
  }
  return list.map((block, index) => (
    <Fragment key={index}>{show(block)}</Fragment>
  ))
}

// For a caller that already holds the tree, such as the editor.
export function MarkdownBlocks({
  blocks,
  mention,
  labels,
  title,
}: Omit<MarkdownTextProps, 'text'> & { readonly blocks: readonly Block[] }) {
  return (
    <TextBody>
      <Blocks
        list={blocks}
        mention={mention}
        labels={labels}
        levels={levelsBelow(title, blocks)}
      />
    </TextBody>
  )
}

export function MarkdownText({
  text,
  mention,
  labels,
  title,
}: MarkdownTextProps) {
  // The tree goes to a component of its own, so the compiler keeps it while
  // only `mention` or `labels` change.
  return (
    <MarkdownBlocks
      blocks={parse(text)}
      mention={mention}
      labels={labels}
      title={title}
    />
  )
}
