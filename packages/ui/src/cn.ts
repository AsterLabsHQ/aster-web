import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'micro',
        'caption',
        'body',
        'body-lg',
        'title-sm',
        'title',
        'title-lg',
        'display',
      ],
      radius: ['type-sm'],
      shadow: ['raised', 'overlay', 'floating'],
      ease: ['enter', 'exit'],
      spacing: [
        'textarea-min',
        'textarea-max',
        'field-label',
        'control-xs',
        'control-sm',
        'control-md',
        'control-lg',
        'control-xl',
      ],
    },
    classGroups: {
      duration: [{ duration: ['fast', 'base', 'slow'] }],
      delay: [{ delay: ['intent'] }],
      animate: [{ animate: ['none', 'spin', 'pulse'] }],
      z: [{ z: ['sticky', 'drawer', 'popover', 'dialog', 'toast'] }],
    },
  },
})

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes))
}
