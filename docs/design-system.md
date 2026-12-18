# Aster Web design system

This document says how Aster looks, how screens are put together, and how the codebase keeps them that way.

- **Values** live in the token files in `packages/tokens/src/`. They use the W3C Design Tokens Community Group format (DTCG 2025.10: `$type`, `$value` and `{alias}` references), so design tools and token pipelines can read them.
- **The generator** renders them into CSS, typed names and [the token reference](design-tokens.md), which lists every value and every verified contrast ratio.
- **This document** names tiers, roles and rules only. Change values in the token files, never here.

## Direction

- **Work-management structure.** A space has typed work items: requirement, defect, iteration, version, topic and chart. Work happens in workbenches made of blocks, tables with colored option cells, boards, and a detail drawer with the workflow node graph.
- **Calm chrome.** Neutral surfaces, thin lines and small type let the content lead. Color is reserved for meaning: option values, status, risk, work item type and the single brand color.
- **Dense, not cramped.** Body text is 13 px on a 4 px grid. Large tables can switch to a compact density.
- **Agents are teammates.** Agents appear wherever people do: assignee, activity, comments and mentions. They look different from people.
- **Accessible by construction.** WCAG 2.2 AA. The token gate checks the contrast of every text and control pair.

## Prior art

The architecture follows the mainstream design systems below. It adopts only what each one does well.

| Source                | Adopted                                                                                                                                                                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shadcn/ui             | The CSS-variable contract (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`). The `x` / `x-foreground` pairing. Tailwind `@theme inline` aliases. Code that follows the shadcn conventions works here without renaming. |
| Radix Colors          | Step semantics for ramps: 1–2 app backgrounds, 3–5 component fills, 6–8 borders, 9–10 solids, 11–12 text. Separate light and dark ramps.                                                                                                                                                                  |
| Atlassian, Primer     | Three tiers: primitive, semantic, component. Choose a token by meaning, never because its value looks right. Component tokens are read only inside their component.                                                                                                                                       |
| Material 3, Atlassian | Type steps named for their role (body, title, display), not t-shirt sizes.                                                                                                                                                                                                                                |
| W3C DTCG              | The token file format (stable since 2025.10).                                                                                                                                                                                                                                                             |
| Ant Design, Semi      | Theme and density as switchable algorithms over one token set. Brand color is one ramp, so an organization theme later swaps one ramp.                                                                                                                                                                    |
| Multica               | Semantic utilities only. Tailwind's default palette and scales are removed. Gates reject raw colors, arbitrary values and ad hoc layers. Icons come from one owned entry with glyph names. Motion has rules per interaction.                                                                              |

## 1. Token architecture

| Tier          | Examples                                                                    | Defined in                                 | Who may use it                                                                                                |
| ------------- | --------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Primitive** | `gray.1`–`gray.12`, `indigo.9`, `red.3`, `category.violet`                  | `primitive` token file                     | Only the semantic and component tiers. Primitives never become utilities or CSS variables that code can name. |
| **Semantic**  | `bg-card`, `text-muted-foreground`, `border-input`, `bg-destructive-subtle` | `semantic` token file, one value per theme | `@aster/ui` component code.                                                                                   |
| **Component** | `table-row-selected`, `h-control-sm`, `--row-h`                             | `component` token file                     | Only the component that owns it.                                                                              |

Rules:

- **Choose by meaning.** Pick the role whose name describes what the element is. Never pick a role because its value happens to match the mock.
- **Add a role only for a new meaning.** Do not add one for a new value. If a design needs a value no role has, change the design or propose a role in this document.
- **Component tokens are a last resort.** Add one only when a component needs a value that differs by theme or density and no semantic role expresses it.
- **Domain code never styles.** Outside `@aster/ui`, `className` takes layout utilities only, and only on layout elements and layout primitives. The UI policy gate enforces this today. Every visual decision lives in a `@aster/ui` component variant.

### Naming

- Kebab-case, meaning first: `muted-foreground`, `destructive-subtle`, `table-row-selected`.
- `x` is a fill. `x-foreground` is the text and icon color on that fill.
- For status roles, `x-subtle` is a tinted fill. `x-text` is the text and icon color on neutral surfaces and on `x-subtle`.
- Never put a color, a number or a component in a semantic name. `gray-bg`, `text-2` and `button-blue` are wrong.

### Themes and density

- The target shell resolves the system preference and sets `data-theme="light"` or `"dark"` on `<html>`. The demo starts light and toggles the local Scope. Each theme sets `color-scheme` for native controls and scrollbars.
- The target density setting affects rows and controls while keeping type size fixed. Today `data-density="comfortable"` or `"compact"` changes `--row-h` (also used by the brand mark) and the timeline row metrics (`--timeline-bar-h`, `--timeline-bar-gap` and `--timeline-lane-pad`). Button and input heights stay on their named steps.
- Every semantic role has a value in both themes. A role that is the same in both themes still names its primitive twice.

## 2. Color roles

| Group           | Role                                                                                                                                              | Use                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces        | `background`                                                                                                                                      | The work area behind blocks, tables and board columns.                                                                                       |
|                 | `shell`                                                                                                                                           | The app frame and the rail.                                                                                                                  |
|                 | `shell-hover`                                                                                                                                     | Hover fill on `shell`, such as rail items.                                                                                                   |
|                 | `sidebar`                                                                                                                                         | The sidebar panel.                                                                                                                           |
|                 | `card`                                                                                                                                            | Blocks, cards, the table body and metric cards.                                                                                              |
|                 | `popover`                                                                                                                                         | Floating surfaces: drawer, dialog, popover, menu and toast.                                                                                  |
|                 | `tooltip`, `tooltip-foreground`                                                                                                                   | Passive floating tooltip labels, inverted from panels.                                                                                       |
|                 | `sunken`                                                                                                                                          | Recessed areas inside a card: the table header, the node-graph area and read-only boxes.                                                     |
|                 | `muted`, `muted-hover`                                                                                                                            | Neutral chips and active view tabs. Active tabs use `muted-hover` on hover.                                                                  |
|                 | `accent`                                                                                                                                          | Hover and highlight fill for rows, menu items and ghost buttons. This is shadcn's meaning: a neutral highlight, not the brand color.         |
|                 | `secondary`, `secondary-hover`                                                                                                                    | Neutral filled buttons and their hover state.                                                                                                |
|                 | `scrim`                                                                                                                                           | Modal backdrop.                                                                                                                              |
| Text            | `foreground` (and `card-`, `popover-`, `accent-`, `secondary-foreground`)                                                                         | Primary text and values.                                                                                                                     |
|                 | `muted-foreground`                                                                                                                                | Labels, metadata, counts, timestamps, empty values and secondary navigation text. This is the lightest text role.                            |
|                 | `placeholder`                                                                                                                                     | Input placeholders on `background`, `card`, `popover` and `sunken`.                                                                          |
|                 | `faint-foreground`                                                                                                                                | Non-text marks only: disclosure chevrons, separator glyphs and empty-state art. It meets 3:1 and is never used for text.                     |
| Lines           | `border`                                                                                                                                          | Card, block and panel borders.                                                                                                               |
|                 | `border-subtle`                                                                                                                                   | Row separators, table column lines and inner dividers.                                                                                       |
|                 | `border-strong`                                                                                                                                   | Workflow nodes and connectors, and dashed add buttons.                                                                                       |
|                 | `input`                                                                                                                                           | Boundaries of inputs, checkboxes, radios and selects. Meets 3:1.                                                                             |
|                 | `ring`                                                                                                                                            | Focus-visible outline.                                                                                                                       |
| Brand           | `primary`, `primary-hover`, `primary-foreground`                                                                                                  | Primary buttons, the current node ring and the selected cell outline.                                                                        |
|                 | `link`                                                                                                                                            | Links.                                                                                                                                       |
|                 | `selected`, `selected-hover`, `selected-foreground`                                                                                               | Selected navigation, chips, menus, pressed icon buttons and the active section tab underline. Pressed buttons use `selected-hover` on hover. |
| Status          | `destructive`, `destructive-hover`, `warning`, `success`, `info`, each with `-foreground`, `-subtle` and `-text`                                  | Destructive buttons and the unread badge (`destructive`). Risk and result text: overdue, due today, passed. Banners and inline messages.     |
| Work item types | `type-requirement`, `type-defect`, `type-task`, `type-iteration`, `type-version`, `type-topic`, `type-chart`, `type-home`, plus `type-foreground` | Type icons, timeline 3 px start edges, narrow timeline date marks and milestone diamonds.                                                    |
| Timeline        | `timeline-nonworking`, `timeline-today`, `timeline-bar`                                                                                           | Non-working day column fill, today vertical rule and scheduled bar surface.                                                                  |

Rules:

- One brand color, indigo. Do not introduce a second one.
- Color never carries meaning alone. Tags carry text. Overdue cells say "延期 2 天", not just red. Priority shows its label.
- No gradients, glows or colored shadows.

## 3. Option colors

Single- and multi-select options use one of eight hues: `gray`, `blue`, `green`, `orange`, `purple`, `teal`, `red` and `yellow`. Each hue has three roles:

- `option-<hue>-subtle` with `option-<hue>-text`: the default tag;
- `option-<hue>` with `option-foreground`: the solid tag, for terminal states such as "已上线".

The hue of an option comes from the field configuration. The UI maps the hue key to roles and never derives a color from the option text. The status field uses the same palette, so workflow states look like any other option.

## 4. Work item types

The type icon is a rounded square in `type-<kind>` with a `type-foreground` glyph.

| Size | Square | Radius | Glyph | Where                           |
| ---- | ------ | ------ | ----- | ------------------------------- |
| sm   | 18     | 5      | 12    | Sidebar, table and menu rows    |
| md   | 22     | 6      | 14    | Page header, quick-create tiles |
| lg   | 24     | 6      | 14    | Block titles, empty states      |

The mapping from type to glyph and color lives in the `TypeIcon` component in `@aster/ui`. It is not part of the icon entry.

## 5. Typography

- **Sans:** Inter Variable, self-hosted, for Latin letters and numerals. After it come the system CJK fonts: PingFang SC, Microsoft YaHei UI, Noto Sans CJK SC and Source Han Sans SC. Do not ship a CJK web font or load fonts from third-party hosts.
- **Mono:** the system monospace stack, for code, logs and agent run output only.

Type steps are named for the role the text plays. Each step carries its own line height. Tailwind's default sizes do not exist in this project.

| Utility         | Size / line height | Weight | Use                                                                 |
| --------------- | ------------------ | ------ | ------------------------------------------------------------------- |
| `text-micro`    | 11 / 16            | 500    | Rail labels and numeric badges. Latin digits and short labels only. |
| `text-caption`  | 12 / 18            | 400    | Tags, metadata, timestamps, section labels and table header labels  |
| `text-body`     | 13 / 20            | 400    | Default UI text: navigation, tables, fields and toolbars            |
| `text-body-lg`  | 14 / 22            | 400    | Prose: comments, descriptions and dialog copy                       |
| `text-title-sm` | 14 / 22            | 600    | Block, section and drawer section headings                          |
| `text-title`    | 16 / 24            | 600    | Page title                                                          |
| `text-title-lg` | 18 / 26            | 600    | Detail drawer and dialog title                                      |
| `text-display`  | 22 / 30            | 600    | Metric values                                                       |

- Weights are `font-normal` (400), `font-medium` (500) and `font-semibold` (600). Other weights do not exist. Use 500 for emphasis inside a row, such as the selected item or the current node.
- Numbers in tables, dates, counts and metrics use `tabular-nums`.
- Truncate single-line cells with an ellipsis, and show the full value in a tooltip or the drawer. Never wrap table cells.

## 6. Space, size, shape, elevation, motion and layers

**Spacing** uses Tailwind's 4 px step, such as `gap-2` = 8 and `p-4` = 16. Common gaps are 4, 6, 8, 12 and 16. Panel padding is 16, and the gap between blocks is 12.

**Control heights** are component tokens:

| Utility        | Height | Use                                            |
| -------------- | ------ | ---------------------------------------------- |
| `h-control-xs` | 22     | Tags, chips, inline add buttons                |
| `h-control-sm` | 28     | Toolbar buttons, icon buttons, view tabs       |
| `h-control-md` | 32     | Navigation items, inline inputs, filter fields |
| `h-control-lg` | 36     | Form inputs, the comment composer              |
| `h-control-xl` | 44     | Quick-create tiles, the space switcher         |

**Rows and timeline sizing:** `--row-h` is 40 in comfortable density and 32 in compact density. The single-tier table header is 36 in both. Timeline dimension tokens scale by density and root font size and are always measured from CSS probes in scope:

| Token                 | Comfortable | Compact | Use                                             |
| --------------------- | ----------- | ------- | ----------------------------------------------- |
| `--timeline-header-h` | 56          | 56      | Two-tier timeline and split-mode grid header    |
| `--timeline-group-h`  | 44          | 44      | Group row height                                |
| `--timeline-bar-h`    | 28          | 24      | Scheduled bar face height                       |
| `--timeline-bar-gap`  | 4           | 4       | Vertical gap between stacked sub-lanes          |
| `--timeline-lane-pad` | 6           | 4       | Top and bottom lane padding inside packed lanes |

**Radius:**

| Utility        | Size | Use                                                                   |
| -------------- | ---- | --------------------------------------------------------------------- |
| `rounded-xs`   | 4    | Tags                                                                  |
| `rounded-sm`   | 6    | Buttons, inputs and navigation items                                  |
| `rounded-md`   | 8    | Cards, blocks, popovers and the table container                       |
| `rounded-lg`   | 10   | App panels                                                            |
| `rounded-xl`   | 12   | The drawer and dialogs                                                |
| `rounded-full` | full | Avatars, dots, count badges, switches, radios and workflow nodes only |

Buttons and links are never fully round.

**Elevation:**

| Utility           | Use                    |
| ----------------- | ---------------------- |
| `shadow-raised`   | The selected rail item |
| `shadow-overlay`  | Menus and popovers     |
| `shadow-floating` | The drawer and dialogs |

Panels on `shell` use a `border`, not a shadow.

**Motion** follows each interaction:

- Hover and press use `duration-fast`.
- Menus and popovers enter with `duration-base` and `ease-enter`.
- The drawer and dialogs enter with `duration-slow` and `ease-enter`.
- Exits are shorter than entries and use `ease-exit`.
- Expand and collapse animate height with `duration-base`.
- Under `prefers-reduced-motion`, drop transforms and keep only short fades.
- Never animate table rows during scroll, or values while someone is typing.

**Layers**, from bottom to top: `z-sticky` (sticky headers and frozen columns), `z-drawer`, `z-popover`, `z-dialog`, `z-toast`. No other z-index values exist.

## 7. Icons

- The glyph source is **Lucide**. Product code imports icons only from `@aster/ui/icons`. Only that entry may import `lucide-react`.
- The entry exports a curated set under Lucide's glyph names, such as `Inbox`, `Bug` and `Funnel`. Names describe the symbol, not the feature. A domain meaning, such as "defect type", maps to a glyph inside the component that owns that meaning.
- Because the entry is ours, glyphs can be redrawn later without touching callers.
- Size and stroke:

  | Size | Pixels | Where                                      |
  | ---- | ------ | ------------------------------------------ |
  | `xs` | 12     | Glyphs inside small type icons and avatars |
  | `sm` | 14     | Toolbars, tags and dense rows              |
  | `md` | 16     | Default                                    |
  | `lg` | 18     | The rail                                   |

  Every size uses stroke 2 on the 24 grid. Icons use `currentColor`.

- Decorative icons are `aria-hidden`. Icon-only buttons need a translated `aria-label`.
- Do not use other icon sets, icon fonts, emoji or copied SVG in product UI. The logo lives inside `@aster/ui`.
- To add a glyph, add it to the curated set together with its entry in the icon gallery story.

Initial set: `Inbox`, `SquareCheck`, `LayoutGrid`, `Bot`, `Zap`, `CircleHelp`, `Settings`, `House`, `CircleCheck`, `Bug`, `ListTodo`, `RefreshCw`, `Bookmark`, `Flag`, `ChartColumn`, `FileText`, `Pin`, `Pencil`, `Check`, `Funnel`, `ArrowUpDown`, `Rows3`, `Search`, `Table`, `SquareKanban`, `ChartGantt`, `Ellipsis`, `X`, `Plus`, `Link`, `Star`, `Maximize2`, `ChevronDown`, `ChevronRight`, `ChevronsUpDown`, `Paperclip`, `ArrowUp`, `Calendar`, `Minus`.

Type glyphs:

| Type        | Glyph         |
| ----------- | ------------- |
| home        | `House`       |
| requirement | `CircleCheck` |
| defect      | `Bug`         |
| task        | `ListTodo`    |
| iteration   | `RefreshCw`   |
| version     | `Bookmark`    |
| topic       | `Flag`        |
| chart       | `ChartColumn` |

## 8. People and agents

- **Person avatar:** a circle with the profile image, or one character on `avatar-<n>` with `avatar-<n>-foreground`. The character is the first character of the display name, uppercased for Latin names. There are six tints, chosen by a stable hash of the member id.
- **Agent avatar:** a circle filled with `foreground` with the `Bot` glyph in `card`. It inverts with the theme and never uses a person tint.
- Sizes: 16 in dense lists, 20 in table cells and fields, 24 in comments, 28 in the rail and composer.
- **Agent run state:**
  - Running shows an `info` dot, the label "运行中" and the step progress, such as "第 2/4 步".
  - Waiting for a person shows the yellow subtle tag.
  - Idle shows no dot.
  - A run panel lists the plan steps as done, current or pending, and offers pause and view-log actions.

## 9. App shell

```
┌────┬────────────┬────────────────────────────────────────────────┐
│rail│  sidebar   │ header: type icon · title · view tabs · actions│
│ 60 │    224     ├────────────────────────────────────────────────┤
│    │ space      │ content on background: metrics, blocks, table  │
│    │ switcher   │                         ┌──────────────────┐   │
│    │ features   │                         │ detail drawer 580│   │
│    │ pinned     │                         │ (popover)        │   │
│    │ personal   │                         └──────────────────┘   │
└────┴────────────┴────────────────────────────────────────────────┘
```

- **Rail (60), on `shell`:**
  - Order from the top: brand mark, inbox, my work, spaces, agents, automation. Help and the account avatar sit at the bottom.
  - Each item has an `lg` icon and a `text-micro` label.
  - The active item is `card` with `shadow-raised`. Hover is `shell-hover`.
  - The unread badge is `destructive`.
- **Sidebar (224, resizable from 200 to 320), on `sidebar`:**
  - Order from the top: the space switcher (`h-control-xl`), the "功能" section with type icons, pinned views, then personal views.
  - Items are `h-control-md` with `rounded-sm`. Hover is `accent`.
  - The selected item is `selected` with `selected-foreground` text at weight 500.
  - Section labels are `text-caption` in `muted-foreground`.
- **Header (52):**
  - The type icon (md), the page title (`text-title`) and view tabs, then share and the primary action on the right.
  - Only one primary button per header.
- **Content:** `background` with 16 padding. Blocks and tables sit on `card` with a `border` and `rounded-md`.
- **Detail drawer:**
  - `popover` with `rounded-xl` and `shadow-floating`, inset 12 from the window edges.
  - 580 wide by default (min 480, max 50% of the window). It overlays the content without resizing it.
  - From the top:
    1. breadcrumb and actions: follow, copy link, more, close;
    2. title (`text-title-lg`);
    3. status line;
    4. workflow node graph;
    5. current node card;
    6. section tabs with a 2 px `selected-foreground` underline verified against both `popover` and the `border` divider,
    7. field list;
    8. the comment composer, pinned to the bottom.
- **Responsive:** below `lg` (60rem, 960 px at the default font size) the drawer takes the full width. Below `md` (45rem, 720 px at the default font size) the sidebar collapses behind the space switcher.

## 10. Patterns

### Toolbar and views

- Ghost text buttons with an `sm` icon: 筛选, 排序, 分组, 查找, then the view switcher (表格 ▾).
- The active view tab is `muted` at weight 500.
- Active filters show as removable chips in the toolbar row.

### Table

**Container**

- `card` with a `border` and `rounded-md`.
- The header is `sunken` with `muted-foreground` labels in `text-caption` at weight 500.
- The header and frozen columns are sticky.

**Rows and cells**

- Rows are `--row-h` tall with `border-subtle` row and column lines.
- Hover is `table-row-hover`. The selected row is `table-row-selected`. The active cell has a 2 px inset `primary` outline.
- The first column holds the checkbox and the row number. The title column is the row header.

**Cell renderers**

- text: one line with an ellipsis;
- option: a tag. A multi-option cell shows the tags that fit, then `+N`;
- person: an avatar and the name;
- date and range: tabular figures, such as `12-10 → 12-24`;
- current node: a status dot, the node name and its state;
- link: `link`;
- empty: "暂无" in `muted-foreground`.

**Risk** shows in the schedule cell as text: "延期 N 天" in `destructive-text` and "今日到期" in `warning-text`.

### Tags

- `h-control-xs` with horizontal padding 6, `rounded-xs` and `text-caption`.
- The subtle variant is the default. Use the solid variant only for terminal states.
- A duration after a status tag, such as "6 天", is `muted-foreground` text next to the tag, not inside it.

### Metrics

- A metric card is `card` with a `border`, `rounded-md` and 12 × 16 padding.
- It shows a `muted-foreground` label and a `text-display` value.
- Risk metrics, such as "已逾期", use `destructive-text` for the value.

### Workflow node graph

- Nodes are pills: `rounded-full`, height 26 and `text-caption`. 1 px `border-strong` connectors join them.
- Parallel branches stack vertically between two bracket lines.
- The graph scrolls horizontally inside `sunken`.
- Node states:
  - pending: a `border-strong` border and a gray dot;
  - current: a 1.5 px `primary` border, weight 500, and a dot in the node's status hue;
  - done: a check.
- The current node card follows the graph:
  - Header: the node name, its status tag, the primary "完成节点" action and more actions.
  - Body: the owner, the schedule and the dependencies, as fields.

### Fields

- A field has a 96 px label column and a value column. Labels are `muted-foreground`.
- Required fields show a `destructive-text` asterisk.
- Empty values show "待填" in `placeholder`.
- Editing happens inline on click and keeps the same row height.
- Group fields under `text-title-sm` headings, such as 基本信息 and 人员安排. Use two columns when the drawer is at least 560 wide.

### Board

- Columns are workflow nodes or option values on `background`.
- A column header shows the state icon, the name, the count and an add button.
- A card shows:
  - the ID with the priority;
  - the title at weight 500;
  - the assignee with the relative time.

  A running agent adds a "运行中" chip.

### Comments and activity

- The composer is pinned to the bottom of the drawer. It shows the current user's avatar and an input with the placeholder "写评论，@ 提及成员或智能体".
- Comment bodies are `text-body-lg`.
- Activity lines are `text-caption` in `muted-foreground`, with actor names in `foreground`.

### Timeline and Gantt

- **Container and headers:** `card` with `border` and `rounded-md`. A single native vertical scroller owns vertical movement; the two-tier time header, lane heading and split-mode grid `thead` stick at `top-0` (`--timeline-header-h`). Separate bottom horizontal scrollbar strips sit outside the vertical scroller.
- **Calendar marks:** Non-working days from the caller calendar fill `timeline-nonworking` (preserving 1 px isolated holidays without dividing borders). Today highlights its lower header tick (`selected` / `selected-foreground`) and draws a 2 px `timeline-today` rule above non-working shading and behind opaque bar faces and milestone halos.
- **Bars:** Opaque `timeline-bar` surface with a 1 px `border`, `rounded-xs`, and a 3 px start edge in `type-<kind>`. Height is `--timeline-bar-h`.
- **Content priority:** Reserve title readability first. As painted bar width narrows, progressively drop trailing `CountBadge`, then the `StatusDot` + node pair, then replace the text type `Tag` with a small `TypeIcon` (`sm`, 18 px), then show title only, and finally draw a plain date mark when no text fits. Full unwrapped values (type, stage, count, filter state, owner, estimate, schedule, dependencies) always live in the scrollable bar detail card.
- **Dimmed and milestone states:** Bars outside the active filter use opaque `sunken` fill, `border-subtle`, `muted-foreground` text and `border-strong` edges (never reducing text or diamond opacity). Milestones render as rotated 12 px diamonds (`rotate-45`) with a `border-strong` outline inside an opaque `card` gap halo.
- **Focus:** Active keyboard bars use a 2 px `ring` outline verified at ≥ 3:1 against `timeline-bar`, `sunken`, `accent`, `card` and `timeline-nonworking`.

### Space home

- Blocks sit on a five-column grid:
  - the announcement (2 columns);
  - quick documents (3 columns);
  - a quick-create row of type tiles (`h-control-xl`);
  - embedded tables;
  - the agent activity feed.

## 11. Accessibility

- Text meets 4.5:1. Controls and focus indicators meet 3:1. The token gate expands the surface groups in `contrast.json` in both themes. It checks matching foregrounds on resting and hover fills, status and option text on subtle fills, and type glyphs on every type fill. Each hover fill must differ from its resting surface. A new role that will carry text or act as a boundary goes in with its contrast pairs in the same change.
- Focus-visible uses a 2 px `ring` outline with a 2 px offset. Tag actions use an inset outline in the verified Tag foreground so the mark stays on its fill. Pressed icon buttons keep a separate 2 px inner border in `selected-foreground`.
- Touch targets are at least 24 × 24, and 44 on quick-create tiles.
- Every drag has a keyboard path and a menu path.
- Tables support arrow navigation. Enter opens a row and Space previews it.

## 12. Enforcement

The structure prevents style drift; review only confirms it.

| Mechanism                                                                                                                                                                                                        | Prevents                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Tailwind's default color, type size, font, weight, radius, shadow and easing scales are removed. Only the roles in this document generate utilities.                                                             | Raw palette classes such as `bg-blue-500` or `text-sm` |
| The UI policy gate allows `className` outside `@aster/ui` only on layout elements and layout primitives, and only with layout utilities. It also rejects `style` props and `cva` outside `@aster/ui`.            | Screens that restyle components                        |
| The UI policy gate rejects unregistered bracket or parenthesis values, numeric layers and durations, and literal paint colors. Use registered geometry, including the Base UI transform origin and the row size. | One-off values inside components                       |
| Only the Storybook gallery implementation can import `@aster/tokens/reference` for source aliases. The import rules allow only `@aster/ui/icons` to import `lucide-react`.                                       | Icon drift                                             |
| The token gate checks drift and every contrast pair in both themes.                                                                                                                                              | Unreadable or unverified colors                        |
| Storybook foundation stories and visual baselines cover both themes and both densities.                                                                                                                          | Unnoticed visual regressions                           |

## Changing the system

- Value changes go through the token files and the generator. The contrast gate and the visual baselines must pass in both themes and both densities.
- A new role, pattern or glyph updates this document and the matching story in the same pull request.
