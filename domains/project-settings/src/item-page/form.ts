import type { Definition, Form, FormTab, ItemType } from '../api'
import { fieldsOf } from '../bindings'
import {
  askedOf,
  askedProblem,
  fieldOf,
  firstAsked,
  type Asked,
  type AskedProblem,
} from '../forms/asked'
import { formIn, itemPageSlot, startForm } from '../forms/edit'
import { nameProblem } from '../limits'

type FormGroup = FormTab['groups'][number]

// The page as one list. A group goes on to the next one, and a tab to the next tab, so
// whoever moves a line moves it in the page. The server knows each part by `own`.
export type PageLine =
  | {
      readonly kind: 'tab'
      readonly id: string
      readonly own: string
      readonly name: string
      readonly views?: true
    }
  | {
      readonly kind: 'group'
      readonly id: string
      readonly own: string
      readonly name: string
      readonly tab?: string
    }
  | {
      readonly kind: 'field'
      readonly id: string
      readonly asked: Asked
    }

export type PageValues = {
  // The type has a page of its own. Otherwise it shows every field.
  readonly own: boolean
  readonly lines: readonly PageLine[]
}

// A tab, a group and a field can have the same ID, and so can groups of two tabs.
export const fieldLine = (asked: Asked): PageLine => ({
  kind: 'field',
  id: 'field/' + asked.id,
  asked,
})
const heading = (kind: 'tab' | 'group', own: string): PageLine => ({
  kind,
  id: kind + '/' + own,
  own,
  name: '',
})
export const newTab = (own: string) => heading('tab', own)
export const newGroup = (own: string) => heading('group', own)

export const mostTabs = 12
export const mostGroups = 24

// A new group goes in the last tab. A group before the first tab gets a tab of its own.
export function headingsIn(lines: readonly PageLine[]) {
  let tabs = 0
  let groups = 0
  let excess: PageLine | undefined
  for (const line of lines) {
    if (line.kind === 'field') continue
    if (line.kind === 'tab') {
      tabs += 1
      groups = 0
    } else {
      if (tabs === 0) tabs = 1
      groups += 1
    }
    if (tabs > mostTabs || groups > mostGroups) excess ??= line
  }
  return { tabs, groups, excess }
}

// It shows related items. The app cannot make such a tab yet, so it stays.
export const hasViews = (line: PageLine) =>
  line.kind === 'tab' && line.views === true

function linesOf(
  { fields, detailLayout }: Form,
  type: ItemType,
): readonly PageLine[] {
  const asked = new Map(fields.map((one) => [one.fieldId, askedOf(one, type)]))
  if (!detailLayout) return [...asked.values()].map(fieldLine)
  return detailLayout.tabs.flatMap((tab): readonly PageLine[] => [
    {
      kind: 'tab',
      id: 'tab/' + tab.id,
      own: tab.id,
      name: tab.name,
      ...(tab.relatedViews !== undefined && { views: true }),
    },
    ...tab.groups.flatMap((group): readonly PageLine[] => [
      {
        kind: 'group',
        id: 'group/' + tab.id + '/' + group.id,
        own: group.id,
        name: group.name,
        tab: tab.id,
      },
      ...group.fieldIds.flatMap((id) => {
        const one = asked.get(id)
        return one ? [fieldLine(one)] : []
      }),
    ]),
  ])
}

export function valuesOf(definition: Definition, type: ItemType): PageValues {
  const form = formIn(definition, type, itemPageSlot)
  return {
    own: form !== undefined,
    lines: form
      ? linesOf(form, type)
      : fieldsOf(definition, type).map(({ id }) =>
          fieldLine(firstAsked(type, id)),
        ),
  }
}

export const askedIn = (lines: readonly PageLine[]) =>
  lines.flatMap((line) => (line.kind === 'field' ? [line.asked] : []))

// Without tabs and groups, the page shows the fields one after the other.
function layoutOf(
  lines: readonly PageLine[],
  firstTab: string,
  newId: () => string,
  beforeTabs: readonly FormTab[],
): readonly FormTab[] {
  const tabs: FormTab[] = []
  const beforeGroups = beforeTabs.flatMap(({ groups }) => groups)
  // The server wants a tab around every group.
  function openTab() {
    const tab = tabs.at(-1) ?? { id: newId(), name: firstTab, groups: [] }
    if (tabs.length === 0) tabs.push(tab)
    return tab
  }
  function put(tab: FormTab, groups: readonly FormGroup[]) {
    tabs.splice(-1, 1, { ...tab, groups })
  }
  for (const line of lines) {
    if (line.kind === 'tab') {
      const name = line.name.trim()
      const before = beforeTabs.find(({ id }) => id === line.own)
      tabs.push({ ...before, id: line.own, name, groups: [] })
      continue
    }
    const tab = openTab()
    const { groups } = tab
    if (line.kind === 'group') {
      // Two groups that had the same ID in two tabs can now stand in one.
      const taken = groups.some(({ id }) => id === line.own)
      const id = taken ? newId() : line.own
      const name = line.name.trim()
      const inTab =
        line.tab === undefined
          ? undefined
          : beforeTabs.find((one) => one.id === line.tab)
      const before =
        inTab?.groups.find((one) => one.id === line.own) ??
        beforeGroups.find((one) => one.id === line.own)
      put(tab, [...groups, { ...before, id, name, fieldIds: [] }])
      continue
    }
    const last = groups.at(-1)
    if (!last) continue
    const fieldIds = [...last.fieldIds, line.asked.id]
    put(tab, groups.with(-1, { ...last, fieldIds }))
  }
  return tabs
}

const isHeading = ({ kind }: PageLine) => kind !== 'field'

// The form as it goes into the configuration. What this dialog does not know stays.
export function formOf(
  { own, lines }: PageValues,
  definition: Definition,
  type: ItemType,
  firstTab: string,
  newId: () => string,
): Form | undefined {
  if (!own) return undefined
  const before = formIn(definition, type, itemPageSlot)
  const { detailLayout, ...rest } = startForm(before, type, itemPageSlot, newId)
  const asked = askedIn(lines)
  const headed = lines.some(isHeading)
  // The layout says the order then. The form keeps its own, so nothing looks changed.
  const order = new Map(
    headed ? before?.fields.map(({ fieldId }, index) => [fieldId, index]) : [],
  )
  const placeOf = ({ id }: Asked) => order.get(id) ?? order.size
  return {
    ...rest,
    fields: asked
      .toSorted((one, other) => placeOf(one) - placeOf(other))
      .map((one) => fieldOf(one, before, type)),
    ...(headed && {
      detailLayout: {
        ...detailLayout,
        tabs: layoutOf(lines, firstTab, newId, detailLayout?.tabs ?? []),
      },
    }),
  }
}

export type PageProblem = {
  readonly kind:
    'loose' | 'empty' | 'unnamed' | 'long' | 'excess' | AskedProblem['kind']
  readonly line: PageLine
}

// The first thing that the server would refuse.
export function problemOf(
  definition: Definition,
  type: ItemType,
  { own, lines }: PageValues,
): PageProblem | undefined {
  if (!own) return undefined
  const { tabs, excess } = headingsIn(lines)
  for (const [index, line] of lines.entries()) {
    if (line === excess) return { kind: 'excess', line }
    const next = lines.at(index + 1)
    if (line.kind === 'field') {
      // The nearest heading above it.
      const above = lines.slice(0, index).findLast(isHeading)
      if (tabs > 0 && above?.kind !== 'group') return { kind: 'loose', line }
      continue
    }
    const problem = nameProblem(line.name)
    if (problem)
      return { kind: problem === 'missing' ? 'unnamed' : 'long', line }
    // A group needs a field, and a tab needs a group.
    const filled =
      line.kind === 'group'
        ? next?.kind === 'field'
        : (next !== undefined && next.kind !== 'tab') || hasViews(line)
    if (!filled) return { kind: 'empty', line }
  }
  const broken = askedProblem(fieldsOf(definition, type), type, askedIn(lines))
  return broken && { kind: broken.kind, line: fieldLine(broken.asked) }
}
