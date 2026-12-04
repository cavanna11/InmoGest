'use client';

import { useActionState, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FormMessage, SubmitButton } from '@/components/form-feedback.tsx';
import { Checkbox } from '@/components/ui/checkbox.tsx';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field.tsx';
import { describedBy, Field as LegacyField, Input as LegacyInput } from '@/components/ui/form-controls.tsx';
import { Input } from '@/components/ui/input.tsx';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.tsx';
import { Alert } from '@/components/ui/surfaces.tsx';
import { useFieldValidation } from '@/hooks/use-field-validation.ts';
import { formValues, idle } from '@/lib/action.ts';
import { organizationSettingsSchema } from '@/lib/schemas.ts';
import { updateOrganizationAction, uploadLogoAction } from './actions.ts';

export type OrganizationFormValues = {
  name: string;
  slug: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  defaultCurrency: string;
  agentsCanReassign: boolean;
  usdRateEnabled: boolean;
  usdRate: number | null;
};

function parseSettings(data: FormData) {
  return organizationSettingsSchema.safeParse(formValues(data));
}

function TextField({
  name,
  label,
  hint,
  error,
  ...props
}: { name: string; label: string; hint?: string | undefined; error?: string | undefined } & Omit<React.ComponentProps<'input'>, 'name'>) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input id={name} name={name} aria-invalid={error ? true : undefined} aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined} {...props} />
      {error ? <FieldError id={`${name}-error`}>{error}</FieldError> : hint ? <FieldDescription id={`${name}-hint`}>{hint}</FieldDescription> : null}
    </Field>
  );
}

export function OrganizationSettingsForm({ values, disabled }: { values: OrganizationFormValues; disabled: boolean }) {
  const [state, action] = useActionState(updateOrganizationAction, idle);
  const [slug, setSlug] = useState(values.slug);
  const [rateEnabled, setRateEnabled] = useState(values.usdRateEnabled);
  const { formRef, onChange, onBlur, onSubmitCapture, error: e } = useFieldValidation(parseSettings, state.fieldErrors, { warnUnsaved: true });
  useEffect(() => {
    if (state.status === 'success' && state.message) toast.success(state.message);
  }, [state]);
  const slugChanged = slug.trim() !== values.slug;

  return (
    <form ref={formRef} action={action} onChange={onChange} onBlur={onBlur} onSubmitCapture={onSubmitCapture} className="grid gap-6" noValidate>
      {state.status === 'error' ? <FormMessage state={state} /> : null}
      <fieldset disabled={disabled} className="grid gap-6">
        <FieldGroup>
          <TextField name="name" label="Nombre de la inmobiliaria" defaultValue={values.name} required autoComplete="organization" error={e('name')} />
          <TextField
            name="slug"
            label="Dirección pública"
            hint="Se usa en las direcciones públicas de tus propiedades: /p/tu-inmobiliaria/…"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            error={e('slug')}
          />
          {slugChanged ? (
            <Alert variant="warning">
              Al cambiar la dirección cambia la URL pública de la inmobiliaria. Los enlaces con la dirección anterior van a
              redirigir a la nueva, y la anterior queda reservada para tu inmobiliaria.
            </Alert>
          ) : null}
          <div className="grid gap-6 sm:grid-cols-2">
            <TextField name="contactEmail" label="Email de contacto (opcional)" type="email" inputMode="email" autoComplete="email" defaultValue={values.contactEmail} error={e('contactEmail')} />
            <TextField name="contactPhone" label="Teléfono de contacto (opcional)" type="tel" inputMode="tel" autoComplete="tel" hint="Con característica, por ejemplo 11 2345-6789." defaultValue={values.contactPhone} error={e('contactPhone')} />
          </div>
          <TextField
            name="websiteUrl"
            label="Sitio web (opcional)"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://www.tuinmobiliaria.com.ar"
            hint="Si tenés web propia, aparece en la página pública de cada propiedad."
            defaultValue={values.websiteUrl}
            error={e('websiteUrl')}
          />
          <Field data-invalid={e('defaultCurrency') ? true : undefined}>
            <FieldLabel htmlFor="defaultCurrency">Moneda por defecto</FieldLabel>
            <Select name="defaultCurrency" defaultValue={values.defaultCurrency} disabled={disabled}>
              <SelectTrigger id="defaultCurrency" className="w-full sm:max-w-xs" aria-describedby="defaultCurrency-hint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ARS">Pesos (ARS)</SelectItem>
                  <SelectItem value="USD">Dólares (USD)</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription id="defaultCurrency-hint">Con la que arrancan las propiedades nuevas.</FieldDescription>
          </Field>
        </FieldGroup>

        <FieldSet>
          <FieldLegend>Cómo trabaja el equipo</FieldLegend>
          <Field orientation="horizontal">
            <Checkbox id="agentsCanReassign" name="agentsCanReassign" defaultChecked={values.agentsCanReassign} disabled={disabled} />
            <FieldLabel htmlFor="agentsCanReassign" className="font-normal">
              Los agentes pueden reasignar contactos, conversaciones y tareas a otros agentes
            </FieldLabel>
          </Field>
        </FieldSet>

        <FieldSet>
          <FieldLegend>Dólar para comparar</FieldLegend>
          <Field orientation="horizontal">
            <Checkbox
              id="usdRateEnabled"
              name="usdRateEnabled"
              checked={rateEnabled}
              onCheckedChange={(checked) => setRateEnabled(checked === true)}
              disabled={disabled}
            />
            <FieldLabel htmlFor="usdRateEnabled" className="font-normal">
              Comparar búsquedas y propiedades en distinta moneda con una cotización manual
            </FieldLabel>
          </Field>
          <TextField
            name="usdRate"
            label="Pesos por dólar"
            inputMode="decimal"
            autoComplete="off"
            placeholder="1.200"
            hint={rateEnabled ? 'Ej.: si un cliente busca hasta USD 100.000, también ve propiedades en pesos hasta ese valor.' : 'Activá la opción de arriba para usarla.'}
            defaultValue={values.usdRate ?? ''}
            // Solo lectura (no deshabilitado) mientras la opción está apagada: así el valor guardado se
            // sigue enviando y no se pierde al guardar.
            readOnly={!rateEnabled}
            aria-disabled={!rateEnabled || undefined}
            className="sm:max-w-40 read-only:bg-muted read-only:text-muted-foreground"
            error={e('usdRate')}
          />
        </FieldSet>

        <div>
          <SubmitButton pendingLabel="Guardando…">Guardar cambios</SubmitButton>
        </div>
      </fieldset>
    </form>
  );
}

export function LogoForm({ currentLogoUrl, disabled }: { currentLogoUrl: string | null; disabled: boolean }) {
  const [state, action] = useActionState(uploadLogoAction, idle);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      {currentLogoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- logo subido por la inmobiliaria, tamaño chico; sin optimización de imágenes por ahora
        <img src={currentLogoUrl} alt="Logo actual" className="h-16 w-auto max-w-48 rounded-md border border-border bg-background object-contain p-2" />
      ) : (
        <p className="text-sm text-muted-foreground">Todavía no cargaste un logo.</p>
      )}
      <fieldset disabled={disabled} className="grid gap-4">
        <LegacyField id="logo" label="Imagen del logo" hint="PNG, JPG o WebP, hasta 2 MB." error={e.logo}>
          <LegacyInput id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" aria-invalid={e.logo ? true : undefined} aria-describedby={describedBy('logo', { hint: true, error: e.logo })} />
        </LegacyField>
        <div>
          <SubmitButton variant="outline" pendingLabel="Subiendo…">
            Subir logo
          </SubmitButton>
        </div>
      </fieldset>
    </form>
  );
}
