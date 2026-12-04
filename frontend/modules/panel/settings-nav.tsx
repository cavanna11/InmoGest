'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils.ts';
import { isCurrent, navigationGroups } from './navigation.ts';

/**
 * Pestañas de Configuración: las secciones (inmobiliaria, equipo, WhatsApp, integraciones, plan y
 * perfil) son páginas separadas; esta barra permite pasar de una a otra sin volver al menú. Usa la
 * misma lista que el menú lateral, así un agente solo ve "Mi perfil".
 */
export function SettingsNav({ isOwner }: { isOwner: boolean }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // En el celular la barra se desliza: la pestaña actual queda a la vista, sin mover la página.
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);
  const items = navigationGroups(isOwner).find((group) => group.id === 'configuracion')?.items ?? [];
  if (items.length < 2) return null;
  return (
    <nav ref={navRef} aria-label="Secciones de configuración" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-lg bg-muted p-1">
        {items.map((item) => {
          const current = isCurrent(item.href, pathname);
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors',
                  current ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
