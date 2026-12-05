'use client';

import { ErrorState, type ErrorBoundaryProps } from '@/components/error-state.tsx';

// Dentro del panel: el menú y la barra superior siguen funcionando.
export default function PanelError(props: ErrorBoundaryProps) {
  return <ErrorState {...props} home={{ href: '/panel', label: 'Volver a Hoy' }} />;
}
