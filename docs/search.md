# The search

`GlobalSearch` of `@aster/search` finds work items and projects from every page. "Search" in the rail opens it, and so do Ctrl+K and ⌘K. It asks the public API for everything and knows only what the member may see.

## Opening

- **The keys** work wherever the focus is, also on a keyboard without Latin letters. An element that uses them itself keeps them, such as the comment editor, where they set a link. They do nothing while another dialog covers the rail.
- The dialog starts empty each time and asks the server anew, so nobody finds what they may no longer see. Escape closes it, and the focus goes back to where it was.
- The first page loads the dialog after itself, so it is there at the first press. If it cannot load, a message says so and the page stays.

## Before a text

Without a text the dialog shows the eight work items that the member opened last, in a drawer or on their own page. `useVisit` tells the server about each of them. If that fails, nothing happens.

## Results

- The search begins 300 ms after the last letter, and not while an input method composes. It takes ten work items and ten projects, also what is done. Further ones are not loaded: a line says that there are more, because a longer text finds the right one sooner than a longer list.
- **The results from before stay** until the new ones are here. Enter does nothing meanwhile, so nobody opens a hit of an earlier text. One result is always highlighted, at first the first one, so everyone sees what Enter opens.
- Following a hit closes the dialog and moves the focus to the page, also when that page is open already.
- **A hit** links to the item or project. Work items show their code, when present, before the project name, including in recent items. The title keeps its space when this detail is shortened. A check marks completed items. A match in a description or comment appears below the title.
- **Item codes** use the title scope. The server ranks exact code matches before prefixes. A code hit can have a title excerpt without any highlighted letters.
- **Title highlights** count Unicode code points in the original spelling of the excerpt. The app maps these ranges back to the full title, accounting for the excerpt's single spaces. It leaves the title unmarked if the excerpt cannot be located.
- A screen reader hears how many results there are.
- One or two characters only match the start of a title or code. The dialog explains this when there are no results.
- After a failure the dialog offers to try again.

## Verification

- **Unit tests:** the places of a match in the title, and the pieces of a marked text.
- **Browser tests** of the app over a simulated server: opening by key and by button, the arrow keys, following a hit, where the focus goes, the items opened last, late answers, a failure, and the keys while a dialog is open.
- **Story `UI/SearchDialog`:** the groups, the keyboard and the line in place of results.
