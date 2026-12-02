import { cn } from '@/lib/utils'

export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div className={cn('bg-muted animate-pulse rounded-xl', className)} aria-hidden {...props} />
  )
}
