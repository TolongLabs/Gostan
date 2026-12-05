import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import * as React from 'react'

const inputVariants = cva(
  'min-h-11 w-full min-w-0 rounded-[9px] border px-3 text-base transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[var(--bad-ink)] md:text-sm',
  {
    variants: {
      variant: {
        default: 'border-input bg-background text-foreground placeholder:text-muted-foreground',
        'last-light':
          'border-[var(--ll-secondary)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--ll-secondary)] hover:border-[var(--text)]'
      }
    },
    defaultVariants: { variant: 'last-light' }
  }
)

function Input({
  className,
  type,
  variant,
  ...props
}: React.ComponentProps<'input'> & VariantProps<typeof inputVariants>) {
  return <input type={type} data-slot="input" className={cn(inputVariants({ variant }), className)} {...props} />
}

export { Input }
