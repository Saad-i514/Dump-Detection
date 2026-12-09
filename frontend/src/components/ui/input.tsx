import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-sm border border-border bg-surface px-3 py-1.5 text-base text-charcoal transition-[color,background-color,border-color,box-shadow] duration-180 ease-out outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-charcoal placeholder:text-text-muted hover:border-border-strong focus-visible:border-indigo focus-visible:ring-3 focus-visible:ring-ochre/45 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-alt disabled:opacity-55 aria-invalid:border-clay aria-invalid:ring-3 aria-invalid:ring-clay/30 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
