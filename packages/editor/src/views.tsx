import { MarkdownBlocks, type Block } from '@aster/markdown'
import { ComposerKept, Mention as MentionText } from '@aster/ui'
import { Selection } from '@tiptap/extensions'
import { TaskItem } from '@tiptap/extension-list'
import {
  ReactNodeViewRenderer,
  type Extensions,
  type ReactNodeViewProps,
} from '@tiptap/react'
import { createContext, useContext } from 'react'
import { Kept, Mention, nodes } from './schema'
import { shownPerson } from './shown-person'
import { Typing } from './typing'
import type { ComposerLabels, MentionCandidate } from './types'

type Shown = {
  readonly people: ReadonlyMap<string, MentionCandidate>
  readonly labels: ComposerLabels
}

export const ShownContext = createContext<Shown | null>(null)

export function createShown(
  candidates: readonly MentionCandidate[],
  labels: ComposerLabels,
): Shown {
  return {
    people: new Map(candidates.map((person) => [person.id, person])),
    labels,
  }
}

function useShown() {
  const shown = useContext(ShownContext)
  if (!shown) throw new Error('COMPOSER_REQUIRED')
  function mention(id: string) {
    return shownPerson(shown?.people.get(id))
  }
  return { mention, labels: shown.labels }
}

function MentionView({ node }: ReactNodeViewProps) {
  const { mention } = useShown()
  function show() {
    const person = mention(String(node.attrs.memberId))
    if (!person) return '@' + String(node.attrs.name)
    return <MentionText name={person.name} agent={person.agent} />
  }
  return <span data-node-view-wrapper="">{show()}</span>
}

function KeptView({ node }: ReactNodeViewProps) {
  const { mention, labels } = useShown()
  return (
    <ComposerKept>
      <MarkdownBlocks
        blocks={[node.attrs.block as Block]}
        mention={mention}
        labels={labels.markdown}
      />
    </ComposerKept>
  )
}

export function extensions(
  labels: ComposerLabels,
  headings: boolean,
): Extensions {
  return [
    ...nodes(
      Kept.extend({ addNodeView: () => ReactNodeViewRenderer(KeptView) }),
      Mention.extend({
        addNodeView: () => ReactNodeViewRenderer(MentionView, { as: 'span' }),
      }),
      headings,
    ),
    TaskItem.configure({
      nested: true,
      a11y: {
        checkboxLabel: ({ textContent }) =>
          textContent === '' ? labels.emptyTask : textContent,
      },
    }),
    Typing,
    Selection.configure({ className: 'composer-selection' }),
  ]
}
