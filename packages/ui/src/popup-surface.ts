import { cva } from 'class-variance-authority'
export const popupSurface = cva(
  'max-h-(--available-height) max-w-(--available-width) origin-(--transform-origin) rounded-md bg-popover wrap-anywhere text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
  {
    variants: {
      kind: {
        popover: 'w-70 overflow-auto p-3',
        order:
          'flex w-100 flex-col overflow-hidden has-data-search-list:w-max has-data-search-list:min-w-60',
        panel:
          'flex w-150 flex-col overflow-hidden has-data-search-list:w-max has-data-search-list:min-w-60',
        bar: 'p-1',
        mentions: 'w-70 overflow-auto p-1',
        menu: 'w-45 overflow-auto p-1',
        select: 'overflow-auto p-1',
        search: 'flex min-w-60 flex-col overflow-hidden',
      },
    },
  },
)
