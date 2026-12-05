import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import * as React from 'react'

const textareaVariants = cva(
  'min-h-20 w-full min-w-0 rounded-[9px] border px-3 py-2 text-base transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[var(--bad-ink)] md:text-sm',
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

function Textarea({
  className,
  variant,
  ...props
}: React.ComponentProps<'textarea'> & VariantProps<typeof textareaVariants>) {
  return <textarea data-slot="textarea" className={cn(textareaVariants({ variant }), className)} {...props} />
}

export { Textarea }
