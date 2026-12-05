'use client'

import * as React from 'react'
import { cn } from 'cn'
import { Switch as SwitchPrimitive } from 'radix-ui'

function Switch({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: 'sm' | 'default'
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'group/switch relative inline-flex h-11 min-w-11 shrink-0 items-center rounded-full outline-none before:absolute before:inset-x-0 before:inset-y-1.5 before:rounded-full before:border before:border-[var(--ll-secondary)] before:bg-[var(--panel)] data-[size=default]:w-14 data-[size=sm]:w-11 data-[size=sm]:before:inset-y-3 data-checked:before:border-[var(--ready-ink)] data-checked:before:bg-[var(--ready)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ink)]',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none relative ml-1 block rounded-full bg-[var(--ll-secondary)] transition-transform group-data-[size=default]/switch:size-6 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-6 group-data-[size=sm]/switch:data-checked:translate-x-6 data-checked:bg-[var(--ready-ink)] motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
