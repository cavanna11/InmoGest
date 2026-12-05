'use client';

import { ErrorState, type ErrorBoundaryProps } from '@/components/error-state.tsx';
import { themeScript } from '@/components/theme.tsx';
import './globals.css';
import '../styles/mobile.css';

// Último recurso: falló la estructura de la página, así que trae su propio <html>.
export default function GlobalError(props: ErrorBoundaryProps) {
  return (
    <html lang="es-AR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="grid min-h-dvh place-items-center p-6 font-sans">
        <title>Error · InmoPanel</title>
        <ErrorState {...props} home={{ href: '/', label: 'Ir al inicio' }} />
      </body>
    </html>
  );
}
