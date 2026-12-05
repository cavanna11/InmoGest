'use client';

import { ErrorState, type ErrorBoundaryProps } from '@/components/error-state.tsx';

export default function Error(props: ErrorBoundaryProps) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <ErrorState {...props} home={{ href: '/', label: 'Ir al inicio' }} />
    </main>
  );
}
