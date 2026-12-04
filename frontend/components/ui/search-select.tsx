'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import { cn } from '@/lib/utils.ts';

export type SearchOption = { value: string; label: string; keywords?: string[] };

/**
 * Selector con búsqueda (shadcn Combobox: Popover + Command) para listas largas, como contactos o
 * propiedades. El valor viaja en un campo oculto con `name`, así sirve en formularios comunes.
 */
export function SearchSelect({
  id,
  name,
  options,
  defaultValue = '',
  placeholder,
  searchPlaceholder,
  emptyText,
  invalid,
  describedBy,
  onValueChange,
}: {
  id: string;
  name: string;
  options: SearchOption[];
  defaultValue?: string | undefined;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  invalid?: boolean;
  describedBy?: string | undefined;
  onValueChange?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(options.some((option) => option.value === defaultValue) ? defaultValue : '');
  const selected = options.find((option) => option.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn('h-10 w-full justify-between px-3 font-normal', !selected && 'text-muted-foreground', invalid && 'border-destructive')}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronsUpDown aria-hidden="true" className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  onSelect={(next) => {
                    setValue(next);
                    setOpen(false);
                    onValueChange?.(next);
                  }}
                >
                  <Check aria-hidden="true" className={cn(value === option.value ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
      {/* Después del botón: al buscar el primer campo con error, el foco va al botón y no a este campo. */}
      <input type="hidden" name={name} value={value} />
    </Popover>
  );
}
