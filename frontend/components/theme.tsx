'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { THEME_COLORS } from '@/lib/theme-colors.ts';
import { cn } from '@/lib/utils.ts';

// Modo de color: claro por defecto, oscuro o el del sistema. La elección vive en localStorage
// (preferencia del navegador, no de la cuenta) y se aplica como data-theme en <html> (styles/tokens.css).

export type ThemeChoice = 'light' | 'dark' | 'system';
const STORAGE_KEY = 'inmopanel-theme';
const EVENT = 'inmopanel-theme-change';

/**
 * Script que corre antes de pintar (va en el <head>): evita el parpadeo del tema claro al cargar en
 * oscuro y sigue los cambios del sistema cuando la elección es "system".
 */
export const themeScript = `(function(){try{var k='${STORAGE_KEY}',m=window.matchMedia('(prefers-color-scheme: dark)');function a(){var c=localStorage.getItem(k);var d=c==='dark'||(c==='system'&&m.matches);document.documentElement.dataset.theme=d?'dark':'light';var t=document.querySelector('meta[name="theme-color"]');if(t)t.setAttribute('content',d?'${THEME_COLORS.dark}':'${THEME_COLORS.light}');}a();document.addEventListener('DOMContentLoaded',a);m.addEventListener('change',a);window.addEventListener('${EVENT}',a);window.addEventListener('storage',a);}catch(e){}})();`;

function readChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'dark' || value === 'system' ? value : 'light';
  } catch {
    return 'light';
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Elección de modo de color guardada en este navegador ("claro" hasta hidratar). */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readChoice, () => 'light' as ThemeChoice);
}

/** Modo que se ve en pantalla (resuelve "según el sistema"), para componentes que lo necesitan. */
export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => 'light',
  );
}

export function chooseTheme(choice: ThemeChoice) {
  choose(choice);
}

function choose(choice: ThemeChoice) {
  try {
    localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Sin almacenamiento (modo privado estricto): se aplica solo en esta página.
    document.documentElement.dataset.theme = choice === 'dark' ? 'dark' : 'light';
  }
  window.dispatchEvent(new Event(EVENT));
}

const OPTIONS = [
  { value: 'light', label: 'Modo claro', Icon: Sun },
  { value: 'dark', label: 'Modo oscuro', Icon: Moon },
  { value: 'system', label: 'Según el sistema', Icon: Monitor },
] as const;

/** Un solo botón claro/oscuro, para las barras donde no entra el selector de tres opciones. */
export function ThemeButton({ className }: { className?: string }) {
  const resolved = useResolvedTheme();
  const label = resolved === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return (
    <Button type="button" variant="ghost" size="icon" className={cn('size-9', className)} aria-label={label} title={label} onClick={() => choose(resolved === 'dark' ? 'light' : 'dark')}>
      {resolved === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  // En el servidor no hay elección guardada: se muestra "claro" hasta hidratar.
  const current = useSyncExternalStore(subscribe, readChoice, () => 'light' as ThemeChoice);
  return (
    <div role="radiogroup" aria-label="Modo de color" className={cn('inline-flex rounded-full border border-border bg-muted p-0.5', className)}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          data-touch
          aria-checked={current === value}
          aria-label={label}
          title={label}
          onClick={() => choose(value)}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground',
            current === value && 'bg-surface text-primary shadow-sm',
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" />
        </button>
      ))}
    </div>
  );
}
