import { cva } from 'class-variance-authority'

export type SkeletonShape = 'text' | 'circle' | 'block'
export type SkeletonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export type SkeletonProps = {
  shape: SkeletonShape
  size?: SkeletonSize
}

const skeleton = cva('block bg-muted motion-safe:animate-pulse', {
  variants: {
    shape: {
      text: 'w-full rounded-xs',
      circle: 'shrink-0 rounded-full',
      block: 'w-full rounded-md',
    },
    size: {
      xs: '',
      sm: '',
      md: '',
      lg: '',
      xl: '',
    },
  },
  compoundVariants: [
    { shape: 'text', size: 'xs', class: 'h-4' },
    { shape: 'text', size: 'sm', class: 'h-5' },
    { shape: 'text', size: 'md', class: 'h-6' },
    { shape: 'text', size: 'lg', class: 'h-7' },
    { shape: 'text', size: 'xl', class: 'h-control-md' },
    { shape: 'circle', size: 'xs', class: 'size-4' },
    { shape: 'circle', size: 'sm', class: 'size-5' },
    { shape: 'circle', size: 'md', class: 'size-6' },
    { shape: 'circle', size: 'lg', class: 'size-7' },
    { shape: 'circle', size: 'xl', class: 'size-control-xl' },
    { shape: 'block', size: 'xs', class: 'h-control-xs' },
    { shape: 'block', size: 'sm', class: 'h-control-sm' },
    { shape: 'block', size: 'md', class: 'h-control-md' },
    { shape: 'block', size: 'lg', class: 'h-control-lg' },
    { shape: 'block', size: 'xl', class: 'h-control-xl' },
  ],
})

export function Skeleton({ shape, size = 'md' }: SkeletonProps) {
  return <span aria-hidden="true" className={skeleton({ shape, size })} />
}
