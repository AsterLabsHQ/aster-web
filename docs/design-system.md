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
| **Primitive** | `gray.1`–`gray.12`, `violet.9`, `red.3`, `category.violet`                  | `primitive` token file                     | Only the semantic and component tiers. Primitives never become utilities or CSS variables that code can name. |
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
|                 | `ring`                                                                                                                                            | Focus-visible outline and the active cell outline.                                                                                           |
|                 | `invalid`                                                                                                                                         | Invalid control boundaries and grid error outlines. Meets 3:1.                                                                               |
|                 | `scrollbar-thumb`, `scrollbar-thumb-hover`                                                                                                        | Thin native scrollbar thumb and hovered thumb on scrollable data panes and horizontal strips. Meets 3:1.                                     |
| Brand           | `primary`, `primary-hover`, `primary-foreground`                                                                                                  | Primary buttons and the current node ring.                                                                                                   |
|                 | `link`                                                                                                                                            | Links.                                                                                                                                       |
|                 | `selected`, `selected-hover`, `selected-foreground`                                                                                               | Selected navigation, chips, menus, pressed icon buttons and the active section tab underline. Pressed buttons use `selected-hover` on hover. |
| Status          | `destructive`, `destructive-hover`, `warning`, `success`, `info`, each with `-foreground`, `-subtle` and `-text`                                  | Destructive buttons and the unread badge (`destructive`). Risk and result text: overdue, due today, passed. Banners and inline messages.     |
| Work item types | `type-requirement`, `type-defect`, `type-task`, `type-iteration`, `type-version`, `type-topic`, `type-chart`, `type-home`, plus `type-foreground` | Type icons, timeline 3 px start edges, narrow timeline date marks and milestone diamonds.                                                    |
| Timeline        | `timeline-nonworking`, `timeline-today`, `timeline-bar`                                                                                           | Non-working day column fill, today vertical rule and scheduled bar surface.                                                                  |

Rules:

- One brand color, violet. Do not introduce a second one.
- In the light theme, primary buttons, checked boxes and focus outlines use `#684aff`. Selected items use `#efebff` with `#5535dc` text.
- In the dark theme, primary buttons and checked boxes use `#6f57ff` to keep a 3:1 contrast on selected cards. Selected items use `#2c2552`. Their text, links and focus outlines use `#a899ff`.
- A work item type keeps its own color when the brand changes. The iteration icon stays indigo, `#4b5bdc`.
- Color never carries meaning alone. Tags carry text. Overdue cells say "延期 2 天", not just red. Priority shows its label.
- No gradients, glows or colored shadows.

### Timeline dependencies

Use `timeline-link` for quiet 1 px routes and `timeline-critical` for 2 px routes and inset bar outlines. Keep the focus outline visible outside the critical outline. Broken links use a 4 px dash and 3 px gap, with `warning-text` on ordinary routes. A highlighted route uses a 2 px `ring` stroke. Fade unrelated paths to 40% over `duration-fast`, instantly with reduced motion. An 8 px predecessor lead and 12 px successor lead leave room for 4 px corners. Arrowheads are 7 px long and wide in every state. The stroke overlaps the base by at most 1 px. A detour covers the row divider and, for a 2 px stroke, the pixel below it. A 16 px stub with an open circle marks an endpoint outside the result.

## 3. Option colors

Single- and multi-select options and workflow statuses share ten hues. The names are `gray`, `blue`, `green`, `orange`, `purple`, `teal`, `red`, `yellow`, `pink` and `brown`. Each hue has three roles.

- `option-<hue>-subtle` with `option-<hue>-text`: the default tag;
- `option-<hue>` with `option-foreground`: the solid tag, for terminal states such as "已上线".

`optionHue` from `@aster/ui` looks up a configured color in the generated palette. An option with no color keeps the gray tag. A status with no color keeps the cue for its category. The name stays visible alongside a swatch or inside a tag, including in the keyboard-accessible color picker. The Tag and Badge stories show every hue in both themes.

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
- **Mono:** the system monospace stack, for code, logs and agent run output only. The same CJK fonts come after it, because the default monospace font for Chinese on Windows is a bitmap font.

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

| Utility        | Height | Use                                                    |
| -------------- | ------ | ------------------------------------------------------ |
| `h-control-xs` | 22     | Tags, inline add buttons                               |
| `h-control-sm` | 28     | Toolbar buttons, filter chips, icon buttons, view tabs |
| `h-control-md` | 32     | Navigation items, inline inputs, filter fields         |
| `h-control-lg` | 36     | Form inputs, the comment composer                      |
| `h-control-xl` | 44     | Quick-create tiles, the space switcher                 |

**Rows and timeline sizing:** `--row-h` is 40 in comfortable density and 32 in compact density. The single-tier table header is 36 in both. Timeline dimension tokens scale by density and root font size and are always measured from CSS probes in scope:

| Token                  | Comfortable | Compact | Use                                               |
| ---------------------- | ----------- | ------- | ------------------------------------------------- |
| `--timeline-header-h`  | 56          | 56      | Two-tier timeline and split-mode grid header      |
| `--timeline-group-h`   | 44          | 44      | Group row height                                  |
| `--timeline-bar-h`     | 28          | 24      | Scheduled bar face height                         |
| `--timeline-bar-gap`   | 4           | 4       | Vertical gap between stacked sub-lanes            |
| `--timeline-lane-pad`  | 6           | 4       | Top and bottom lane padding inside packed lanes   |
| `--timeline-strip-min` | 8           | 8       | Minimum height floor for horizontal scroll strips |
| `--timeline-load-h`    | 20          | 20      | Hours of the days at the bottom of a lane         |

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

| Utility           | Use                                                                           |
| ----------------- | ----------------------------------------------------------------------------- |
| `shadow-raised`   | The selected rail item, the segmented tab indicator and hovered timeline bars |
| `shadow-overlay`  | Menus and popovers                                                            |
| `shadow-floating` | The drawer and dialogs                                                        |

Panels on `shell` use a `border`, not a shadow.

**Motion** follows one rule: **chrome animates, data stays instant.** Controls, indicators, overlays and handles get short, token-driven transitions; rows, cells, lanes, bars and their contents appear, move and recolor instantly because they move under the pointer during native scrolling and virtualization reuses their DOM nodes.

- Hover and press use `duration-fast`. Resize affordances wait `delay-intent` on pointer hover-in before highlighting, and respond immediately on focus, keyboard action and drag.
- Menus and popovers enter with `duration-base` and `ease-enter`.
- The drawer and dialogs enter with `duration-slow` and `ease-enter`.
- Exits are shorter than entries and use `ease-exit`.
- Every transition names its exact CSS properties (`transition-colors`, `transition-opacity`, `transition-transform` or a registered property list). `transition-all` and bare `transition` are forbidden.
- Under `prefers-reduced-motion`, except for the color and opacity changes below, non-overlay chrome transitions and loading pulses turn off (`0s` / `none`), programmatic smooth scrolls fall back to `'auto'`, and overlays drop scale transforms to keep only a `duration-fast` opacity fade.

| Element                                                                  | Trigger                                                                                                                                             | Property                                                                                             | Duration and easing                                                                    | Reduced-motion behavior                                           |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Switch                                                                   | Checked state changes                                                                                                                               | Track background and thumb translation                                                               | `duration-base`                                                                        | Only the track changes color over time                            |
| Radio dot                                                                | Checked state changes                                                                                                                               | Opacity and scale                                                                                    | `duration-fast`                                                                        | Fade only                                                         |
| Radio card                                                               | Pointer enters or leaves an available, unselected card                                                                                              | `border-color`                                                                                       | `duration-fast`                                                                        | Instant                                                           |
| Buttons, icon buttons, breadcrumb actions, tabs and shell navigation     | Pointer hover and press                                                                                                                             | `color`, `background-color`, `border-color` (`transition-colors`)                                    | `duration-fast`                                                                        | No transition (`0s`)                                              |
| Grid group and tree expand chevrons                                      | Expanded state toggle (`ChevronRight` rotated 90°)                                                                                                  | `transform`, `rotate` (`transition-transform`)                                                       | `duration-base`, `ease-enter`                                                          | No transition (`0s`)                                              |
| Column sort indicator                                                    | Sort direction change (`ArrowUp` rotated 180° for descending)                                                                                       | `transform`, `rotate` (`transition-transform`)                                                       | `duration-fast`, `ease-enter`                                                          | No transition (`0s`)                                              |
| Column header menu trigger (`···`)                                       | Header `:hover`, active header cell (`data-active`), or open menu (`data-popup-open`) under `can-hover` (always visible on coarse/no-hover devices) | `opacity` (`transition-opacity`)                                                                     | `duration-fast`                                                                        | No transition (`0s`)                                              |
| Split separator and column resize handle                                 | Pointer hover-in after `delay-intent`; immediate on focus, keyboard resize, active drag and hover-out                                               | `color`, `background-color`, `border-color` (`transition-colors`)                                    | `duration-fast`, `delay-intent` on hover-in only                                       | No delay, no transition (`0s`)                                    |
| Segmented view switcher indicator (`Tabs.Indicator`)                     | Active tab change                                                                                                                                   | `translate`, `width` (`transition-[translate,width]`)                                                | `duration-base`, `ease-enter`                                                          | Indicator jumps (`0s`)                                            |
| Timeline horizontal navigation ("Today" action and cluster chooser pick) | User triggers "Today" or picks a bar in the cluster chooser                                                                                         | Horizontal strip `scrollTo({ left, behavior })`                                                      | Native `'smooth'` scroll                                                               | Instant jump (`'auto'`); keyboard focus reveal is always `'auto'` |
| Loading skeletons (grid and timeline lanes)                              | While loading placeholder is mounted                                                                                                                | `opacity` (`animate-pulse` / `aster-pulse`)                                                          | `animation-pulse` (`ease-in-out`, infinite)                                            | Static (`none`)                                                   |
| Menus, popovers, tooltips, timeline detail card and cluster chooser      | Open and close (`data-starting-style` / `data-ending-style`)                                                                                        | `opacity`, `scale` (`transition-[opacity,scale]`)                                                    | Enter: `duration-base`, `ease-enter`; exit: `duration-fast`, `ease-exit`               | Opacity-only fade (`duration-fast`, no scale)                     |
| Dialog and ConfirmDialog                                                 | Open and close (`data-starting-style` / `data-ending-style`)                                                                                        | Popup: `opacity`, `scale` (`transition-[opacity,scale]`); backdrop: `opacity` (`transition-opacity`) | Enter: `duration-slow`, `ease-enter`; exit: `duration-fast`, `ease-exit`               | Opacity-only fade (`duration-fast`, no scale)                     |
| Detail drawer                                                            | Open and close                                                                                                                                      | Opacity and 24 px of horizontal travel from the right                                                | Enter with `duration-slow` and `ease-enter`, exit with `duration-fast` and `ease-exit` | Fade over `duration-fast`                                         |
| Drawer body                                                              | Change item                                                                                                                                         | Opacity from zero at the top of the new item                                                         | `duration-fast`                                                                        | Same fade                                                         |
| Sidebar drawer                                                           | Open and close                                                                                                                                      | Slide from the start edge and fade the backdrop                                                      | Enter with `duration-slow` and `ease-enter`. Exit with `duration-fast` and `ease-exit` | Fade only with `duration-fast`                                    |
| Sidebar actions                                                          | Hover, focus or open menu                                                                                                                           | Opacity                                                                                              | `duration-fast`                                                                        | Instant                                                           |
| Sidebar sections                                                         | Fold or unfold                                                                                                                                      | None                                                                                                 | Instant                                                                                | Instant                                                           |
| Toasts                                                                   | Arrival, removal and the change of place of the others                                                                                              | `opacity`, `transform` (CSS on the toast root)                                                       | Enter and move: `duration-base`, `ease-enter`; exit: `duration-fast`, `ease-exit`      | Opacity-only fade (`duration-fast`), place changes at once        |
| Workflow mark and node border                                            | Node state changes                                                                                                                                  | Mark opacity and scale, border color                                                                 | `duration-base`                                                                        | Mark fades only                                                   |
| Agent plan mark                                                          | A step changes state or pauses                                                                                                                      | Opacity and scale                                                                                    | `duration-base`                                                                        | Fade only                                                         |
| Workflow card                                                            | Selection changes                                                                                                                                   | Opacity                                                                                              | `duration-fast`                                                                        | Same fade                                                         |
| Inline progress spinner                                                  | While busy indicator is mounted                                                                                                                     | `transform` (`animate-spin` / `aster-spin`)                                                          | `animation-spin` (`linear`, infinite)                                                  | Static (`none`)                                                   |

**Never animated:**

- **Grid rows and cells (hover, selection, active outline and cell values):** rows move under a stationary pointer during native scrolling, and virtualization recycles row and cell nodes across display indices.
- **Timeline lanes, bars, milestones and marks (hover, selection, active ring, hover elevation and scale changes):** bars are virtualized data surfaces; hover applies `shadow-raised` and active focus draws its ring instantly without layout shift, and scale changes recompute geometry in one frame.
- **Group and tree row insertion and removal:** display rows come from the virtualizer; animating row insertion or height would lag rapid keyboard traversal and fight virtualized row measurements.
- **Split-pane collapse, restore and drag resize:** animating `--pane-width` would relayout and remeasure both virtualized panes on every frame.
- **Today vertical rule, non-working calendar shading and sticky headers:** coordinate marks must stay locked to the timeline canvas without lag.
- **Keyboard focus reveal (`revealRange` and `revealItemSubRange`):** APG keyboard navigation requires the active cell or bar to be visible immediately on each key press rather than chasing an in-flight smooth scroll.
- **Anything tied to scroll position:** scroll-driven animations and sticky-shadow-on-scroll effects compete with native async panning.
- **Values while someone is typing:** typed characters and inline validation feedback must update without latency.

**Layers**, from bottom to top: `z-sticky` (sticky headers and frozen columns), `z-drawer`, `z-popover`, `z-dialog`, `z-toast`. No other z-index values exist. What opens inside a dialog stays in the layer of the dialog.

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

  Every size uses stroke 2 on the 24 grid. Only the glyph in a checked box uses stroke 3. Icons use `currentColor`.

- Decorative icons are `aria-hidden`. Icon-only buttons need a translated `aria-label`.
- Do not use other icon sets, icon fonts, emoji or copied SVG in product UI. The logo lives inside `@aster/ui`.
- To add a glyph, add it to the curated set together with its entry in the icon gallery story.

Initial set: `Inbox`, `SquareCheck`, `LayoutGrid`, `Bot`, `Zap`, `CircleHelp`, `Settings`, `House`, `CircleCheck`, `Bug`, `ListTodo`, `RefreshCw`, `Bookmark`, `Flag`, `ChartColumn`, `FileText`, `Pin`, `Pencil`, `Check`, `Funnel`, `ArrowUpDown`, `Rows3`, `Search`, `Table`, `SquareKanban`, `ChartGantt`, `Ellipsis`, `X`, `Plus`, `Link`, `Star`, `Maximize2`, `ChevronDown`, `ChevronRight`, `ChevronsUpDown`, `Paperclip`, `ArrowUp`, `Calendar`, `Minus`, `CircleAlert`.

Spaces choose among `House`, `Building2`, `Code`, `Film`, `Layers`, `Rocket` and `Shapes`. Work item types choose among `Layers`, `List`, `SquareKanban`, `Box`, `Bookmark` and `Clipboard`. A project is `FolderKanban`.

Use `Clock` for waiting nodes and blockers. Use `User` for a person field, `Hash` for a number field, `GripVertical` for reordering, `FoldHorizontal` to collapse a board column and `ArrowRight` between old and new activity values.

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
- **Agent runs** sit above the activity in the drawer. Show the agent, a state tag and the current step count. Starting and running are blue, waiting is yellow, completed is green and failed is red. Queued, paused and cancelled are gray.
- Keep Pause or Resume in the header as a secondary action. Put a question first on `option-yellow-subtle` with the only primary action. Name the person who can answer. Show any result next, then the plan. Only a working step spins. Use a yellow clock while waiting and a pause mark while paused. Keep the log closed until requested. See [the run contract](agent-run.md).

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

Use the [app shell](app-shell.md) around the page. Keep the frame mounted. Only the current place and unread count should draw attention. The page and each navigation list scroll independently. The rail, sidebar and detail drawer share a thin overlay scrollbar. Show a hint only for clipped link labels.

- **Rail (60), on `shell`:**
  - Order from the top: brand mark, inbox, my work, spaces, agents, automation. Help and the account avatar sit at the bottom.
  - Each link is at least 48 high with an `lg` icon above a `text-micro` label. Leave 2 px on either side of the label. Both use `muted-foreground` at rest. Only the middle list scrolls.
  - The active item is `card` with `shadow-raised`. Hover is `shell-hover`.
  - The `destructive` unread badge sits above the icon at its end edge. It takes no space in the row.
- **Sidebar (224, resizable from 200 to 320), on `sidebar`:**
  - Order from the top: the space switcher (`h-control-xl`), the "功能" section with type icons, pinned views, then personal views.
  - Items are `h-control-md` with `rounded-sm` and equal space on both sides. Hover is `accent`. Drag the end edge or Tab to it to resize.
  - The selected item is `selected` with `selected-foreground` text at weight 500.
  - Section labels are `text-caption` in `muted-foreground`. A folded section retains the current item. The menu replaces the count in a fixed slot. A `border-subtle` line separates the fixed switcher from the list while scrolled.
- **Header (52):**
  - The type icon (md), the page title (`text-title`) and view tabs, then share and the primary action on the right.
  - Use `card` with a `border-subtle` line below. Keep actions intact, with at most one primary. The tabs start 12 px after the title. Long titles shrink to 6 rem before the tabs scroll. Short titles keep their natural width.
- **Content:** `background` with 16 padding. Blocks and tables sit on `card` with a `border` and `rounded-md`.
- **Detail drawer:**
  - `popover` with `rounded-xl` and `shadow-floating`, inset 12 from the window edges.
  - 580 wide by default (min 480, max 50% of the window). It overlays the content without resizing it.
  - Keep the list interactive. A press outside leaves the drawer open. Below `lg` it fills the window and traps focus.
  - The 52 px header and optional footer stay in place. Show a `border-subtle` line at each edge where more content lies out of view. Only the body scrolls.
  - Resize from the left edge by dragging or by tabbing to the handle and using the arrow keys. See [Detail drawer](detail-drawer.md).
  - From the top:
    1. breadcrumb, actions and close. The breadcrumb gives up space first.
    2. title (`text-title-lg`);
    3. status line;
    4. workflow node graph;
    5. current node card;
    6. section tabs with a 2 px `selected-foreground` underline verified against both `popover` and the `border` divider,
    7. field list;
    8. the comment composer, pinned to the bottom.
- **Responsive:** below `lg` (60rem, 960 px at the default font size) the drawer takes the full width. Below `md` (45rem, 720 px at the default font size) the header shows a button for the sidebar. It opens a modal drawer next to the rail. Its `scrim` fades like the one of Dialog.

## 10. Patterns

### Empty states

`EmptyState` pairs an explanation with one optional action. Supply a pending label to keep focus on that button while the request runs. A separate navigation link can lead to a related page, even when the action is unavailable. The link keeps a real address for opening in another tab.

### Toolbar and views

- Ghost text buttons with an `sm` icon: 筛选, 排序, 分组, 查找, then the view switcher (表格 ▾).
- The active view tab is `muted` at weight 500. Mutually exclusive layout modes inside a view (such as Table, Table + Timeline, Timeline) use the `segmented` `Tabs` variant: a `muted` pill track with a sliding `card` indicator (`shadow-raised`).
- Saved views have one `ViewBar` on `card` below the header. Keep All and the current view visible. Move other names into a searchable More list as room runs out. A person glyph marks personal views, a warning triangle flags stale settings and the plus button stays at the end. The layout switch stays in the header.
- Put `QuickFilterChips` beside search. Use `muted` for available filters and a `selected` fill with a `selected-foreground` border for active ones. Let the strip scroll inside the toolbar so search remains reachable.
- A page with more sections than a row of tabs can hold uses `PageSections`: links in groups, 176 wide, that stay beside the section while it scrolls. The current one looks like that of the sidebar. When the page has less room than `toolbar`, the links form one row above the section that scrolls, without the names of the groups.
- Active filters show as removable chips in the toolbar row. [The view toolbar](view-query.md) specifies the row and its panels.

### Reordering rows

Use a `GripVertical` menu button at the start of each row. Keep the pointer on the same spot on the row during a drag. Other rows make room over `duration-base`. Reduced motion moves rows instantly. Return focus to the grip and announce the new position.

### Bulk actions

Use the APG toolbar pattern with one tab stop. Center the bar on the whole frame. Use the 44 px control height, a popover surface, a border and the overlay shadow. Leave 16 px on each side and below it. Keep the count in tabular figures and move trailing actions into More as space shrinks. Destructive actions stay at the end of the menu. The bar rises 8 px while fading in over `duration-base` and leaves over `duration-fast`. Reduced motion keeps only the fade.

### Table

**Container**

- `card` with a `border` and `rounded-md`, using thin themed scrollbars (`scrollbar-thumb` / `scrollbar-thumb-hover`).
- The header is `sunken` with `muted-foreground` labels in `text-caption` at weight 500. Sort direction uses a single `ArrowUp` glyph, rotated 180° for descending. Under fine-pointer hover (`can-hover`), the column menu trigger (`···`) rests at `opacity-0` and reveals on header hover, when its header cell is active, or while its menu is open; on touch and no-hover devices it stays visible.
- The header and frozen columns are sticky.

**Rows and cells**

- Rows are `--row-h` tall with `border-subtle` row and column lines. Group and tree expand toggles rotate a single `ChevronRight` 90° when expanded while rows appear instantly.
- Hover is `table-row-hover`. The selected row is `table-row-selected`. The active cell has a 2 px inset `ring` outline.
- Cell ranges use `selected` over plain, hovered and selected rows. The anchor keeps its row fill and its 2 px outline inside the 1 px `ring` range boundary. Close the boundary on each side of a group row. Pinned and scrolling cells meet without a gap. A standalone editable grid shows a square `ring` handle inside the lower right corner of a range or a single editable active cell. Hide it during editing and in the timeline. The 14 × 14 px target leaves the edit arrow accessible. `Ctrl` + `D` fills down without using the handle. Use a dashed outline for the rows a fill would change. Float the name lookup status and Cancel button at the bottom of the grid.
- The first column holds the row number and the checkbox in one place. The number shows at rest. The checkbox takes its place while the pointer is over the row, while the row is selected and while its cell is active in a focused table. So a long list is not a column of empty boxes. Without a fine pointer the checkbox always shows. The select-all box in the header always shows. The title column is the row header.

**Cell renderers**

- text: one line with an ellipsis;
- option: a tag. A multi-option cell shows the tags that fit, then `+N`;
- person: an avatar and the name;
- date and range: tabular figures, such as `12-10 → 12-24`;
- current node: a status dot, the node name and its state;
- link: `link`, opened by clicking the text or pressing Enter. Dragging from the text selects cells;
- empty: "暂无" in `muted-foreground`.

**Risk** shows in the schedule cell as text: "延期 N 天" in `destructive-text` and "今日到期" in `warning-text`.

### Tags

- `h-control-xs` with horizontal padding 6, `rounded-xs` and `text-caption`.
- The subtle variant is the default. Use the solid variant only for terminal states.
- A duration after a status tag, such as "6 天", is `muted-foreground` text next to the tag, not inside it.

### Grouped links

Use `GroupedLinkList` for groups of destinations with a short summary each. Follow the inbox layout with a quiet caption above each list on `card`. A row has one focus outline, around the whole link. Keep the title first in the space available, with short facts below it. Let the tag and end text move together to a new line on narrow screens. Keep the full summary in a hint on the link. Use tabular figures for the count, code and date.

### Metrics

- A metric card is `card` with a `border`, `rounded-md` and 12 × 16 padding.
- It shows a `muted-foreground` label and a `text-display` value.
- Risk metrics, such as "已逾期", use `destructive-text` for the value.
- The same amount in another unit, such as the estimate, stands below the value in `text-caption`.

### Charts

- A chart answers one question. It has one axis that starts at zero, lines of 2 px and a quiet grid in `border-subtle`.
- The main line of a trend is `primary`. Supporting lines are gray. A metric chart uses `chart-1` through `chart-8` in their fixed order. Never assign a status hue to a line.
- Every chart has a table with the same numbers, a legend for two series or more, and the numbers of a category on pointer hover and keyboard focus.
- A gap means that nobody knows the value. Never draw a guess.

#### Metric charts

`MetricChart` takes a `kind`, an accessible `label`, category names and a list of `MetricSeries`. Each series has an `id`, a `name` and one number or `null` per category. The chart keeps colors by ID while it is mounted. Supply just a `placeholder` while fetching another revision to keep those colors without showing the old numbers. Set a zero-based `slot` to retain a position across mounts. A ninth swatch in `option-gray` represents the sum of the remaining series. A donut takes one nonnegative series and shows at most six slices, combining entries after the fifth when necessary. The original order and all values remain in the table.

Use `format` for the axis and the hints, and `showValues` to keep values beside the category labels. Supply `exact` on each series for the full text in the table. When the exact text has no safe numeric value, give it a null value. The chart then opens directly as a table. A table is also the reading for an unknown kind, or a donut with a negative value or no positive total. Pass the six `labels` for the table and chart actions, the category column, Other, missing values and the empty state.

Bars are at most 24 px across, with a 2 px gap and 4 px corners at the value end. Negative bars extend below zero or to its left. Names truncate first and a hint reveals the full name. Category bands scroll inside the chart when they would otherwise shrink below the pointer targets. Labels always use text roles. In light mode `chart-2` through `chart-5` are below 3:1 on `card`. Every number is available without distinguishing colors, through the category hint and the full table.

The category controls follow the APG toolbar pattern. Tab enters once. Left and Right move across columns, Up and Down between horizontal bars. Focus and hover reveal the values. A click, Enter or Space selects the value. Overlapping points, categories with several keyboard choices and Other open the table with focus on the first matching number. Each table number, indicator and donut key follows the APG button pattern when selectable. The optional `onSelect` receives the original category index, series index and a focus target for the returning dialog.

Place each `Block` inside a `MetricTile` in a `MetricGrid`. At the `toolbar` container width the grid makes room for two tiles per row. A `wide` tile spans both columns. With a `placeholder`, the tile waits for the browser to lay out its content before mounting the block. The placeholder reserves 64 spacing steps and the grid releases its observation as soon as the block mounts.

The kind list in `packages/ui/src/metric-chart/index.tsx` pairs each kind with its file. The axis, bar corners and line segments share the same drawing code as the amount and trend charts. See the MetricChart stories for the seven kinds and edge cases.

### Workflow node graph

- The graph of a work item's workflow stands on `sunken` at the top of the drawer. Nodes are pills of 26 px height in `text-caption`, joined by 1 px `border-strong` lines. Parallel branches stack. It scrolls sideways only.
- A state shows in the border and in a mark before the name, never in the position. The current node has the only `primary` border.
- The card of the selected node follows the graph: the name, its state, one primary action such as "完成节点" and more actions in the header, then the owners, the schedule and the dependencies as fields.
- [The workflow](node-flow.md) specifies the layout, the states, the keys and the card.

### View filters

Use a single `h-control-xl` row of small controls. Filter chips use `muted` and fade in. Mark unavailable values in `destructive-text`. At widths below `toolbar`, collapse the search field and hide the Filter, Sort and Group captions. An empty filter, sort or group shows the same search and field list as SearchSelect. On selection the popover expands in place. Inside the panel, align field, operator, value and remove across groups. Below `filter-panel`, move the value to a second line. New conditions fade in and rise one spacing step over `duration-base`. Reduced motion keeps only the fade.

### Form controls

- A check marks the chosen value of `Select`, `SearchSelect` and the pickers at the end of the row, so the labels share one edge with the text above them. A menu keeps the check at the start, where its other items have an icon. The menu that moves a card is a list of places, so it follows the pickers. A disabled menu item shows its reason below its name.
  Use Switch for an immediate change and Checkbox for a choice saved with a form. RadioGroup presents two to five choices. Cards share a row only when each gets at least `radio-card` of space.

Input, Select and SearchSelect share a border, label and error. When a SearchSelect takes several values, each one shows its own edge: a tag for an option with a hue, an avatar for a person, and a `muted` chip for any other name. Use sm in toolbars and md in inline fields. Textarea grows from three to twelve lines by default. For multiline fields, use `fit="content"` to show every line. A search popup keeps the borderless search row above the list and Clear below it. The caret and the highlighted row show the focus there. Empty states center a muted circular icon, a heading and an optional action.

### Counted toggle

`CountedToggle` pairs two APG buttons. The first toggles membership with Space, Enter or a click. Its icon and label share a target. The selected fill and border show `pressed`. In a drawer narrower than the field-list breakpoint and on a page below `md`, the icon keeps its accessible name and tooltip while the visible label gives way.

For following an item, the visible and accessible labels change together from “Follow” to “Following”. This departs from the APG recommendation for a stable toggle label so that the spoken name matches the words people see and use for voice commands. The control keeps focus and exposes `aria-pressed` in both states.

The next tab stop shows the localized `count` and uses `countLabel` as its full name. It opens the list independently through `onCount`. Pass `countRef` to return focus when the list closes. While a change is pending, `disabled` blocks only `onToggle`.

### Notice bar

`NoticeBar` names a state with a region label, an icon and a short heading. Long notes wrap inside the bar. The optional `detail` can include a block of content with its own retry button. Put actions that change the state in `children`.

### Toasts

A toast reports the result of an action when the place of the action does not show it: a refused move that went back, a bulk change with skipped items, a change that can be undone.

- **Not a toast:** an error of one field (the field shows it), a lasting state (the page shows it), a success that is already visible, and anything that a person must decide (a dialog).
- **Place:** bottom left, 16 px from both edges. The drawer with its comment box is on the right and the bulk bar is in the center, so a toast covers neither.
- **Surface:** `popover` with a border, `rounded-md` and `shadow-overlay`, up to 360 px wide. Keep both side margins on narrow screens. Show a title, optional detail, at most one action and a close button. Neutral toasts have no icon. Use `CircleCheck` for success, `TriangleAlert` for warning and `CircleAlert` for destructive results.
- **Length:** Aim for a title that fits in two lines and detail that fits in three. Both wrap to show the full text at any width.
- **Text:** the title says what happened to which item: "WEB-3 was not moved". The detail says why or what to do next: "Add a reviewer first." No "Error" and no "Success" as a title.
- **Time:** 6 s, or 10 s with an action. A `destructive` toast stays until it is closed. The time stops while the pointer or the focus is on a toast and while the window is in the background.
- **At most three** toasts show, the newest at the bottom. A fourth dismisses the oldest. The same subject replaces its earlier toast in place.

### Fields

- A field has a 96 px label column and a value column. Labels are `muted-foreground`.
- Required fields show a `destructive-text` asterisk.
- Empty values show "待填" in `placeholder`.
- Editing happens inline on click and keeps the same row height.
- Group fields under `text-title-sm` headings, such as 基本信息 and 人员安排. Use two columns when the drawer is at least 560 wide.

### Calendar preview

`CalendarPreviewLayout` places the supplied form beside its preview and wraps the preview below the form when the columns no longer fit. `CalendarMonth` takes a civil month, locale, week start and all days in date order with a date, label, optional detail and off-day flag. The navigation shared with `CalendarFrame` disables steps beyond the first and last years. A step calls `onMonthChange` with the next civil date. Passing an empty list leaves navigation available during a request.

The widget follows the APG data grid with one tab stop. As in the date picker, focus moves between real day buttons so the browser reveals the active button. Arrow keys move by a day or week within the month. Home and End move to the first and last available dates in a row. Control with Home or End moves to the bounds of the month. Page Up and Page Down reach the first or last date because a page is one month. Use the header buttons to change months.

Every cell shows its date and status in words. The full date, status and holiday name form the accessible name. Selecting a date with the keyboard or pointer repeats these below the grid, including any detail clipped in a narrow cell. Off days use the sunken surface. Selection and keyboard focus use their own standard indicators. See the light and dark examples in `UI/CalendarMonth`.

### Date ranges

Use one month with six weeks of seven equal columns. Each day has a target of at least 28 CSS px in both densities and uses tabular figures. Mute adjacent-month and non-working days while keeping them selectable. The localized month and year sit between previous and next icon buttons. Month changes are instant. Only the popup uses overlay motion.

Start and End share the width equally, with an 8 px gap. The focused input has the focus outline. While navigating days, a quieter border identifies the side the next pick will set. Reserve a line under both inputs for validation. When clearing is allowed, keep a trailing Clear action in a fixed footer and disable it when both inputs are empty.

Join the selected dates into a continuous band, rounding the ends of each week and the ends of the range, with 2 px between weeks. Use solid primary endpoints. An open range marks only its one endpoint. Hovering or moving the day focus previews the interval to the opposite endpoint in a neutral fill. Reversed dates have no band. Mark today with a persistent shape that remains visible on endpoints and inside both bands.

### Board

- Columns are workflow nodes, option values or people on `background`, without a box of their own.
- A card is the unit. It shows the key with the priority, the title, the fields of the view, and the person with one note. It has no buttons.
- Dragged cards stay in place at reduced opacity. The picture uses `shadow-overlay`. A `ring` line marks a manual gap. A `rounded-lg` outline in `ring` sits 4 px outside a sorted column where space allows. Forbidden columns fade to 60% opacity over `duration-fast` and explain why in a tooltip.
- Swimlanes share one scroller. The column headings and the current lane heading stick on opaque `background`. A lane heading uses `h-control-lg`, a top `border` and a left-aligned disclosure with the mark, title, count and optional Add. Closed columns show muted count strips.
- [The board](board.md) specifies sizes, states and behavior.
- [The calendar](calendar.md) specifies order, lines, keys and dragging.

### Comments and activity

- The composer is pinned to the bottom of the drawer. It shows the current user's avatar and an input with the placeholder "写评论，@ 提及成员或智能体".
- Comments and changes stand in one feed, oldest first. A comment has a frame, a change is one quiet line. See [the activity contract](activity.md).
- Comment bodies are `text-body-lg`.
- Activity lines are `text-caption` in `muted-foreground`, with actor names in `foreground`.

### Timeline and Gantt

- **Container and headers:** `card` with `border` and `rounded-md`. A single native vertical scroller owns vertical movement; the two-tier time header, lane heading and split-mode grid `thead` stick at `top-0` (`--timeline-header-h`). Separate bottom horizontal scrollbar strips sit outside the vertical scroller on `card` with a top `border-subtle` only, intrinsic native thin scrollbar height (`scrollbar-thumb` / `scrollbar-thumb-hover`), and a `--timeline-strip-min` floor so the strip is never 0 px tall. People-schedule lane headers display muted `tabular-nums` stats separated by decorative `aria-hidden` `·` glyphs while keeping a clean sentence as the accessible name.
- **Calendar marks:** Non-working days from the caller calendar fill `timeline-nonworking` (preserving 1 px isolated holidays without dividing borders). Today highlights its lower header tick (`selected` / `selected-foreground`) and draws a 2 px `timeline-today` rule. The canvas paints the shading, then the active and group fills and row dividers, the today rule, the dependency lines and the bars.
- **Bars:** Opaque `timeline-bar` surface with a 1 px `border`, `rounded-xs`, and a 3 px start edge in `type-<kind>`. Height is `--timeline-bar-h`. Hover raises a bar one elevation step (`shadow-raised`) instantly; selected and active bars keep their ring with no layout shift.
- **Content priority:** Reserve title readability first. As painted bar width narrows, progressively drop trailing `CountBadge`, then the `StatusDot` + node pair, then replace the text type `Tag` with a small `TypeIcon` (`sm`, 18 px), then show title only, and finally draw a plain date mark when no text fits. Full unwrapped values (type, stage, count, filter state, owner, estimate, schedule, dependencies) always live in the scrollable bar detail card.
- **Dimmed and milestone states:** Bars outside the active filter use opaque `sunken` fill, `border-subtle`, `muted-foreground` text and `border-strong` edges (never reducing text or diamond opacity). Milestones render as rotated 12 px diamonds (`rotate-45`) with sharp corners and a `border-strong` edge. The trigger of a milestone or narrow mark stays transparent in every state. Hover changes the diamond or mark edge to `foreground`.
- **Dependency editing:** An editable item shows an 8 px `card` circle 6 px beyond its end on hover and during a link drag. The 2 px `primary` edge has a 1 px `card` surround for contrast on the active row. Its 16 px target starts outside the resize zone. The target bar has a 2 px `ring` outline. A tooltip beside the pointer names the link. It grows to 22.5 rem, and longer text wraps. Draft and proposed lines use the highlighted stroke.
- **Schedule editing:** Hover shows resize grips when the bar has room for two 8 px ends and a 12 px move target. Each grip is a rounded 2 by 12 px mark in `muted-foreground`, 5 px from the outer edge. During a drag the bar moves instantly. A tooltip shows the dates away from the pointer. The old position has a dashed `border-strong` outline. A proposal uses `selected` and a `primary` edge. Only entering, changing or leaving proposed dates uses `duration-base`. Reduced motion makes it instant.
- **Focus:** Active keyboard bars use a 2 px `ring` outline verified at ≥ 3:1 against `timeline-bar`, `sunken`, `accent`, `card`, `timeline-nonworking` and `table-row-selected`.
- **Detail links:** Align list text with the predecessor and successor labels. Extend the hover fill outward and give only actionable links a trailing `muted-foreground` chevron.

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

| Mechanism                                                                                                                                                                                                                                                                                                           | Prevents                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Tailwind's default color, type size, font, weight, radius, shadow and easing scales are removed. Only the roles in this document generate utilities.                                                                                                                                                                | Raw palette classes such as `bg-blue-500` or `text-sm` |
| The UI policy gate allows `className` outside `@aster/ui` only on layout elements and layout primitives, and only with layout utilities. It also rejects `style` props and `cva` outside `@aster/ui`.                                                                                                               | Screens that restyle components                        |
| The UI policy gate rejects unregistered bracket or parenthesis values, numeric layers and durations, and literal paint colors. Use registered geometry, including the Base UI transform origin, active-tab indicator bounds and the row size.                                                                       | One-off values inside components                       |
| The UI policy gate rejects `transition-all` and bare `transition`, requires reduced-motion handling on every transition or animation, and bans transitions and animations in every `grid-*`, `board-*`, `calendar-*` and `timeline-*` file of `packages/ui`. `dataSurfaceMotion` names the few parts that may move. | Decorative or scroll-lagging motion on data surfaces   |
| Only the Storybook gallery implementation can import `@aster/tokens/reference` for source aliases. The import rules allow only `@aster/ui/icons` to import `lucide-react`.                                                                                                                                          | Icon drift                                             |
| The token gate checks drift and every contrast pair in both themes.                                                                                                                                                                                                                                                 | Unreadable or unverified colors                        |
| Storybook foundation stories and visual baselines cover both themes and both densities.                                                                                                                                                                                                                             | Unnoticed visual regressions                           |

## Changing the system

- Value changes go through the token files and the generator. The contrast gate and the visual baselines must pass in both themes and both densities.
- A new role, pattern or glyph updates this document and the matching story in the same pull request.
- Visual baselines live under `tests/browser/baselines/<engine>/` and are verified on `windows-2025` in CI with snapshot updates disabled. The test browsers name their fonts, so a picture made on Windows 11 is right there too. When it is not, look for the cause; do not commit the picture of the runner.

### Selection actions

The selection bar follows the APG Toolbar pattern. Arrow keys move between controls. Home and End reach the first and last controls. Escape returns to the data view. The overflow button opens the APG Menu Button pattern. When a focused action moves into the menu, focus follows it to the trigger.

Supply actions in priority order. A grouped bar shows at most three inline actions, measures the available width and reserves room for the menu whenever necessary. Actions in the same group stay together in the menu. Destructive actions always go last behind a separator. The count and clear control remain reachable as the bar narrows.
