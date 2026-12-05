import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils.ts';

// Tarjetas, avisos y etiquetas (estilo shadcn/ui) con tokens semánticos.

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      data-slot="card"
      className={cn('rounded-xl border border-border bg-surface p-5 text-surface-foreground shadow-(--shadow-card) sm:p-6', className)}
      {...props}
    />
  );
}

/** `as="h1"` cuando la tarjeta es el título de la pantalla (acceso y alta). */
export function CardTitle({ className, as: Heading = 'h2', ...props }: ComponentProps<'h2'> & { as?: 'h1' | 'h2' }) {
  return <Heading className={cn('text-base font-semibold tracking-tight', className)} {...props} />;
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('mt-1 text-sm text-muted-foreground', className)} {...props} />;
}

const alertVariants = cva('rounded-md border px-4 py-3 text-sm', {
  variants: {
    variant: {
      info: 'border-border bg-muted text-foreground',
      success: 'border-success bg-background text-foreground',
      warning: 'border-warning bg-background text-foreground',
      destructive: 'border-destructive bg-background text-foreground',
    },
  },
  defaultVariants: { variant: 'info' },
});

export function Alert({
  className,
  variant,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return (
    <div
      role={variant === 'destructive' || variant === 'warning' ? 'alert' : 'status'}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

// Estados: tinte suave y un punto de color. El texto queda en el color principal (contraste) y el
// estado se entiende por la palabra, no solo por el color.
const dot = 'before:mr-1.5 before:size-1.5 before:shrink-0 before:rounded-full';

const badgeVariants = cva('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: {
    variant: {
      default: 'border-border bg-muted text-foreground',
      success: `border-success/25 bg-success/10 text-foreground ${dot} before:bg-success`,
      warning: `border-warning/30 bg-warning/10 text-foreground ${dot} before:bg-warning`,
      destructive: `border-destructive/25 bg-destructive/10 text-foreground ${dot} before:bg-destructive`,
      brand: 'border-transparent bg-primary-soft text-primary-soft-foreground',
      highlight: 'border-transparent bg-highlight-soft text-highlight-soft-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

export function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  const dotted = variant === 'success' || variant === 'warning' || variant === 'destructive';
  return <span className={cn(badgeVariants({ variant }), dotted && "before:content-['']", className)} {...props} />;
}
