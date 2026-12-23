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

function Blocks({
  list,
  mention,
  labels,
}: {
  readonly list: readonly Block[]
  readonly mention: Resolve
  readonly labels: Labels
}) {
  function show(block: Block) {
    switch (block.kind) {
      case 'paragraph':
        return <p>{inlines(block.children, mention)}</p>
      case 'heading':
        return <TextHeading>{inlines(block.children, mention)}</TextHeading>
      case 'quote':
        return (
          <TextQuote>
            <Blocks list={block.children} mention={mention} labels={labels} />
          </TextQuote>
        )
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
                <Blocks list={children} mention={mention} labels={labels} />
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
}: Omit<MarkdownTextProps, 'text'> & { readonly blocks: readonly Block[] }) {
  return (
    <TextBody>
      <Blocks list={blocks} mention={mention} labels={labels} />
    </TextBody>
  )
}

export function MarkdownText({ text, mention, labels }: MarkdownTextProps) {
  // The tree goes to a component of its own, so the compiler keeps it while
  // only `mention` or `labels` change.
  return (
    <TextBody>
      <Blocks list={parse(text)} mention={mention} labels={labels} />
    </TextBody>
  )
}
