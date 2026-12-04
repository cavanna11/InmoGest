'use client';

import { useActionState, useEffect } from 'react';
import { toast } from 'sonner';
import { FormMessage, SubmitButton } from '@/components/form-feedback.tsx';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field.tsx';
import { Input } from '@/components/ui/input.tsx';
import { useFieldValidation } from '@/hooks/use-field-validation.ts';
import { formValues, idle } from '@/lib/action.ts';
import { profileSchema } from '@/lib/schemas.ts';
import { updateProfileAction } from './actions.ts';

const parseProfile = (data: FormData) => profileSchema.safeParse(formValues(data));

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [state, action] = useActionState(updateProfileAction, idle);
  const { formRef, onChange, onBlur, onSubmitCapture, error: e } = useFieldValidation(parseProfile, state.fieldErrors);
  useEffect(() => {
    if (state.status === 'success' && state.message) toast.success(state.message);
  }, [state]);
  return (
    <form ref={formRef} action={action} onChange={onChange} onBlur={onBlur} onSubmitCapture={onSubmitCapture} className="grid gap-6" noValidate>
      {state.status === 'error' ? <FormMessage state={state} /> : null}
      <FieldGroup>
        <Field data-invalid={e('fullName') ? true : undefined}>
          <FieldLabel htmlFor="fullName">Nombre</FieldLabel>
          <Input id="fullName" name="fullName" defaultValue={fullName} autoComplete="name" required aria-invalid={e('fullName') ? true : undefined} aria-describedby={e('fullName') ? 'fullName-error' : undefined} />
          {e('fullName') ? <FieldError id="fullName-error">{e('fullName')}</FieldError> : null}
        </Field>
        <Field data-invalid={e('phone') ? true : undefined}>
          <FieldLabel htmlFor="phone">Teléfono (opcional)</FieldLabel>
          <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={phone} autoComplete="tel" aria-invalid={e('phone') ? true : undefined} aria-describedby={e('phone') ? 'phone-error' : undefined} />
          {e('phone') ? <FieldError id="phone-error">{e('phone')}</FieldError> : null}
        </Field>
      </FieldGroup>
      <div>
        <SubmitButton pendingLabel="Guardando…">Guardar</SubmitButton>
      </div>
    </form>
  );
}
