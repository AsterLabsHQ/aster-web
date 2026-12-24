# The workflow of a work item

This document specifies the workflow at the top of the detail drawer: the graph of nodes that a work item passes, and the card of the selected node. The table, the board and the Gantt view show one node of many items. Here a person sees all nodes of one item.

## Decisions

- **The graph reads, the card acts.** A node in the graph has one function: select it. Everything a person can do with a node stands in its card, with words.
- **The server decides.** "Complete node" is a request. The graph shows the new state when the server has answered, never before.
- **The picture comes from the definition alone.** The same nodes and edges always give the same graph. A state never moves a node.
- **A list for those who do not see it.** The graph is a tab list in reading order, and each tab says what comes before it.

Two parts: `@aster/node-flow` in `packages/node-flow` holds the layout, the graph and its keyboard. It may import `react`, `@aster/ui` and `@aster/tokens`. The shapes and the card live in `@aster/ui`.

## Interface

```ts
type FlowNode = {
  readonly id: string
  readonly name: string
  readonly state: 'pending' | 'waiting' | 'active' | 'completed' | 'skipped'
  readonly stateText: string // "In progress", "Completed 2 days late"
  readonly hue?: OptionHue // of an active node: the hue of its status
  readonly late?: boolean
  readonly milestone?: boolean
}

type FlowEdge = { readonly from: string; readonly to: string }

type NodeFlowProps = {
  readonly label: string // "Workflow"
  readonly nodes: readonly FlowNode[] // in the order of the definition
  readonly edges: readonly FlowEdge[]
  readonly value: string // the selected node
  readonly onValueChange: (id: string) => void
  readonly follows: (names: readonly string[]) => string // "After Design and Review"
  readonly children: ReactNode // the card of the selected node
}
```

Up to 50 nodes and 250 edges. The server guarantees one start, that every node can be reached, and that no edge leads back. An edge to an unknown node or a loop is a defect of the caller: throw.

## Layout

The layout is one pure function from nodes and edges to columns, rows and lines. Node order breaks ties and orders predecessor names, so reordering edges changes neither the graph nor its reading order.

- **Columns.** A node stands one column after the last of its predecessors. Every edge therefore leads to the right.
- **Rows.** Nodes of one column stand below each other. The order within a column avoids crossings, and equal choices keep the order of the definition. A workflow without branches is one straight line. Branches spread evenly above and below that line.
- **Long edges.** An edge that passes a column takes a row of its own there. No line runs under a node.
- **Lines** leave a node in the middle of its right side and enter in the middle of the left side. They run horizontally and turn only in the space between two columns, with a corner radius of 6 px. Lines from one node share their first piece, lines to one node their last.
- **Sizes.** A node is 26 px high, the space between rows is 8 px, the space between columns 28 px. All nodes of a column are as wide as the widest, up to 160 px. A longer name ends in an ellipsis with the full name as a hint.

One hidden SVG layer draws a path per edge from the layout, the column widths and the spacing measured in the graph.

## Appearance

The graph sits on `sunken` with a `border-subtle` border, `rounded-md` and 12 px inside. Nodes are pills on `card`, `text-caption`, with 12 px at the sides.

| State     | Border                      | Mark before the name      | Name                     |
| --------- | --------------------------- | ------------------------- | ------------------------ |
| pending   | 1 px `border-strong`        | gray dot                  | `muted-foreground`       |
| waiting   | 1 px `border-strong`        | `Clock`                   | `muted-foreground`       |
| active    | 1.5 px `primary`            | dot in `hue`              | `foreground`, weight 500 |
| completed | 1 px `border-strong`        | `Check` in `success-text` | `foreground`             |
| late      | as completed                | `Check` in `warning-text` | `foreground`             |
| skipped   | 1 px dashed `border-strong` | `Minus`                   | `muted-foreground`       |

- `late` applies to completed nodes. Its `stateText` says so in words.
- A milestone has a diamond in place of the dot, and `Check` when it is completed.
- The selected node has the `selected` fill and a `selected-foreground` border for contrast. An active node keeps its thicker edge. The focus ring is the usual one. Selected, active and focused can all be true for one node, and each must stay visible.
- Lines are 1 px `border-strong`. A line from or to a skipped node is dashed.
- The hint of a node gives the name when it is cut, and the state.
- **Motion.** The graph and card appear without motion. When a node changes its state, the mark changes with a fade and a small scale over `duration-base`, and the border changes its color. The content of the card fades in over `duration-fast` when another node is selected. Reduced motion keeps only the fades.

## Scrolling

The graph scrolls sideways and never up or down. It opens with the selected node in the middle, as far as the ends allow, without an animation. A side with more content fades out over 24 px. A node that receives the focus or the selection comes into view together with its neighbors. Centering moves only the graph viewport. The page and drawer keep their positions unless the browser follows focus. A vertical wheel moves the page, not the graph.

## Keyboard and accessibility

The graph uses the tabs of Base UI: a `tablist` named by `label`, one `tab` per node in reading order, column by column from top to bottom, and the card as the `tabpanel`.

- Key each tab by node id so focus stays with the node when rows change.
- The name of a tab is the name of the node with `stateText`. Its description is `follows` with the names of its direct predecessors. The lines are hidden from assistive technology.
- `ArrowLeft`, `ArrowRight`, `Home` and `End` move the focus, `Enter` or `Space` selects. Selecting may load a form, so moving the focus does not select.
- **A second press never completes the next node.** After a node is completed, the caller usually selects the next one. When `value` changes while the focus is inside the card, the focus goes to the tab of the new node. It does not stay on a button that now belongs to another node.

## The card of a node

```ts
type NodeCardProps = {
  readonly level?: 2 | 3 // defaults to 2
  readonly name: string
  readonly state: { readonly text: string; readonly hue: OptionHue }
  readonly note?: string // "Completed by Ava on Dec 12"
  readonly blocked?: string // "Waits for Security review"
  readonly action?: {
    readonly label: string // "Complete node"
    readonly onSelect: () => void
    readonly pending?: string // "Completing…", set while the request runs
    readonly unavailable?: string // why it cannot be used now
  }
  readonly menu?: ReactNode // a Menu with an icon trigger
  readonly children?: ReactNode // a FieldList
}

type NodeOwnersProps = {
  readonly owners: readonly {
    readonly id: string
    readonly person: GridPerson
    readonly confirmed?: string // "Confirmed on Dec 12"
  }[]
  readonly progress?: string // "1 of 3 confirmed", when all owners must confirm
  readonly emptyText: string
}
```

- **Frame:** `card` with a border and `rounded-md`. The header is 44 px high with the name in `text-title-sm`, the state as a `Tag`, then the primary action and the menu at the end. In a narrow card the action and the menu take a second line, so a few letters never stand for the name. After that the name is cut before anything else. Use level 3 below the item heading in the drawer.
- **At most one primary button.** A node that the person cannot complete has none, and `note` or `blocked` says why.
- **`unavailable`** keeps the button in place and focusable, marks it with `aria-disabled`, and gives the reason as its hint and description. A button that vanishes or stays silent teaches nothing.
- **`pending`** shows a spinner in the button, keeps its width and the focus, and ignores further presses.
- **`blocked`** stands above the fields as a quiet line with `Clock`, not as an alarm.
- **Owners** are a list. An owner who has confirmed has a `Check` with `confirmed` as its text. When one owner is enough, no progress is shown.
- A node without fields is its header alone, without an empty body.

## Stories and tests

- **Stories `UI/Workflow`:** `Flow` with the workflow of a requirement (a line, three parallel reviews, development, test, release), where "Complete node" goes to a delayed answer and the next node opens. One node asks for a reviewer first (`unavailable`), one refuses after the press and shows a toast. `Branches` with a skipped branch, an edge that passes two columns, a late node, a milestone and two active nodes. `Large` with 50 nodes. `Dense` with 50 nodes and 249 edges. `Cards` with every state of the card.
- **Unit tests of the layout:** many generated workflows of up to 50 nodes, each checked for the rules above: every edge leads to the right, no two nodes and no line and node share a place, the same input gives the same output, and never more crossings than the order of the definition has. A few written cases pin exact results.
- **Browser flows:** the opening position, selection inside a scrolled drawer, motion on changes only, keys and their scrolling, selecting by pointer and keys, the focus after completing, a double press on "Complete node" sends one request, `unavailable` by pointer and keyboard, a vertical wheel over the graph, reduced motion.
- **Pictures** in both themes: `Flow` at 580 px, `Branches`, `Cards`, `Flow` at 320 px.
