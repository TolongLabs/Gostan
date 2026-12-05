import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import { Slot } from 'radix-ui'
import * as React from 'react'

const primaryAction =
  'border-transparent bg-[var(--act)] text-[var(--act-ink)] hover:bg-[color-mix(in_srgb,var(--act)_88%,var(--act-ink))]'

const buttonVariants = cva(
  'inline-flex min-w-0 max-w-full items-center justify-center gap-2 rounded-[9px] border type-button-14 whitespace-normal wrap-anywhere text-center no-underline transition-colors duration-150 select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        default: primaryAction,
        'last-light': primaryAction,
        outline: 'border-[var(--ll-secondary)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--select)]',
        secondary: 'border-[var(--ll-secondary)] bg-[var(--panel)] text-[var(--text)] hover:bg-[var(--select)]',
        ghost: 'border-transparent text-[var(--ll-secondary)] hover:bg-[var(--select)] hover:text-[var(--text)]',
        destructive: 'border-[var(--bad-ink)] bg-[var(--bad)] text-[var(--bad-ink)] hover:brightness-95',
        link: 'border-transparent text-[var(--text)] hover:bg-[var(--select)] focus-visible:bg-[var(--select)]'
      },
      size: {
        default: 'min-h-11 px-3.5 py-2',
        sm: 'min-h-9 px-3 py-1.5 type-label-13',
        lg: 'min-h-12 px-5 py-2 type-copy-16 font-medium',
        icon: 'size-11 min-h-11 min-w-11 shrink-0',
        'icon-sm': 'size-11 min-h-11 min-w-11 shrink-0'
      },
      shape: {
        rounded: '',
        pill: 'rounded-full px-6'
      }
    },
    defaultVariants: { variant: 'default', size: 'default', shape: 'rounded' }
  }
)

function Button({
  className,
  variant,
  size,
  shape,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />
}

export { Button, buttonVariants }
