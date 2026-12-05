'use client';

import { CalendarClock, CalendarPlus, Check, ListPlus, UserX, X } from 'lucide-react';
import { useActionState, useEffect, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FormMessage, SubmitButton } from '@/components/form-feedback.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field.tsx';
import { Input } from '@/components/ui/input.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import { SearchSelect } from '@/components/ui/search-select.tsx';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.tsx';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet.tsx';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group.tsx';
import { useFieldValidation } from '@/hooks/use-field-validation.ts';
import { useIsMobile } from '@/hooks/use-mobile.ts';
import { formValues, idle } from '@/lib/action.ts';
import { createAppointmentAction, createTaskAction, rescheduleAppointmentAction, setAppointmentStatusAction, setTaskStatusAction } from './actions.ts';
import { contactOption, propertyOption } from './options.ts';
import { appointmentSchema, taskSchema } from './schemas.ts';
import { searchAgendaOptionsAction } from './search-actions.ts';

export type AgendaOptions = {
  contacts: Array<{ id: string; full_name: string }>;
  properties: Array<{ id: string; code: string | null; title: string }>;
  members: Array<{ userId: string; name: string }>;
  currentUserId: string;
  canAssignOthers: boolean;
  today: string;
  /** Preselección al llegar desde la ficha de un contacto o una propiedad. */
  defaultContactId?: string | undefined;
  defaultPropertyId?: string | undefined;
};

function assignable({ members, currentUserId, canAssignOthers }: AgendaOptions) {
  return canAssignOthers ? members : members.filter((member) => member.userId === currentUserId);
}

function data(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

function FormField({ id, label, error, hint, children }: { id: string; label: string; error?: string | undefined; hint?: string; children: ReactNode }) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
    </Field>
  );
}

/** Agente a cargo: "Sin asignar" viaja como "" en un campo oculto (el selector no admite vacío). */
function AgentField({ id, options }: { id: string; options: AgendaOptions }) {
  // Quien no es miembro (por ejemplo, soporte de SEISE) arranca en "Sin asignar".
  const [value, setValue] = useState(assignable(options).some((member) => member.userId === options.currentUserId) ? options.currentUserId : 'none');
  return (
    <FormField id={id} label="A cargo de">
      <input type="hidden" name="assignedUserId" value={value === 'none' ? '' : value} />
      <Select value={value} onValueChange={setValue}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="none">Sin asignar</SelectItem>
            {assignable(options).map((member) => (
              <SelectItem key={member.userId} value={member.userId}>
                {member.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </FormField>
  );
}

const searchContacts = (q: string) => searchAgendaOptionsAction('contacts', q);
const searchProperties = (q: string) => searchAgendaOptionsAction('properties', q);
const parseAppointment = (form: FormData) => appointmentSchema.safeParse(formValues(form));
const parseTask = (form: FormData) => taskSchema.safeParse(formValues(form));

function AppointmentForm({ options, onDone }: { options: AgendaOptions; onDone: () => void }) {
  const [state, action] = useActionState(createAppointmentAction, idle);
  const { formRef, onChange, onBlur, onSubmitCapture, revalidate, error: e } = useFieldValidation(parseAppointment, state.fieldErrors);
  useEffect(() => {
    if (state.status === 'success') {
      toast.success(state.message ?? 'Visita agendada.');
      onDone();
    }
    // Solo al cambiar el resultado del envío (onDone cambia en cada render del padre).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (options.contacts.length === 0 || options.properties.length === 0) {
    return <p className="text-sm text-muted-foreground">Para agendar una visita hace falta tener al menos un contacto y una propiedad cargados.</p>;
  }
  return (
    <form ref={formRef} action={action} onChange={onChange} onBlur={onBlur} onSubmitCapture={onSubmitCapture} noValidate className="grid gap-5">
      {state.status === 'error' && !state.fieldErrors ? <FormMessage state={state} /> : null}
      <FieldGroup>
        <FormField id="contactId" label="Cliente" error={e('contactId')}>
          <SearchSelect
            id="contactId"
            name="contactId"
            options={options.contacts.map(contactOption)}
            search={searchContacts}
            defaultValue={options.defaultContactId}
            placeholder="Elegí un contacto"
            searchPlaceholder="Buscá por nombre…"
            emptyText="No hay contactos con ese nombre."
            invalid={Boolean(e('contactId'))}
            describedBy={e('contactId') ? 'contactId-error' : undefined}
            onValueChange={() => revalidate('contactId')}
          />
        </FormField>
        <FormField id="propertyId" label="Propiedad" error={e('propertyId')}>
          <SearchSelect
            id="propertyId"
            name="propertyId"
            options={options.properties.map(propertyOption)}
            search={searchProperties}
            defaultValue={options.defaultPropertyId}
            placeholder="Elegí una propiedad"
            searchPlaceholder="Buscá por título o código…"
            emptyText="No hay propiedades con eso."
            invalid={Boolean(e('propertyId'))}
            describedBy={e('propertyId') ? 'propertyId-error' : undefined}
            onValueChange={() => revalidate('propertyId')}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="date" label="Día" error={e('date')}>
            <Input id="date" name="date" type="date" defaultValue={options.today} aria-invalid={e('date') ? true : undefined} />
          </FormField>
          <FormField id="time" label="Hora" error={e('time')}>
            <Input id="time" name="time" type="time" defaultValue="10:00" step={900} aria-invalid={e('time') ? true : undefined} />
          </FormField>
        </div>
        <AgentField id="visit-agent" options={options} />
        <FormField id="notes" label="Notas (opcional)" error={e('notes')} hint="Por ejemplo: llevar las llaves, encontrarse en la puerta.">
          <Input id="notes" name="notes" maxLength={2000} autoComplete="off" aria-describedby="notes-hint" />
        </FormField>
      </FieldGroup>
      <SubmitButton pendingLabel="Agendando…">Agendar visita</SubmitButton>
    </form>
  );
}

const PRIORITIES = { low: 'Baja', normal: 'Normal', high: 'Alta' };

function TaskForm({ options, onDone }: { options: AgendaOptions; onDone: () => void }) {
  const [state, action] = useActionState(createTaskAction, idle);
  const [priority, setPriority] = useState('normal');
  const { formRef, onChange, onBlur, onSubmitCapture, revalidate, error: e } = useFieldValidation(parseTask, state.fieldErrors);
  useEffect(() => {
    if (state.status === 'success') {
      toast.success(state.message ?? 'Tarea creada.');
      onDone();
    }
    // Solo al cambiar el resultado del envío (onDone cambia en cada render del padre).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={formRef} action={action} onChange={onChange} onBlur={onBlur} onSubmitCapture={onSubmitCapture} noValidate className="grid gap-5">
      {state.status === 'error' && !state.fieldErrors ? <FormMessage state={state} /> : null}
      <input type="hidden" name="priority" value={priority} />
      <FieldGroup>
        <FormField id="title" label="Qué hay que hacer" error={e('title')}>
          <Input id="title" name="title" maxLength={200} placeholder="Llamar a Jorge por las fotos" autoComplete="off" aria-invalid={e('title') ? true : undefined} aria-describedby={e('title') ? 'title-error' : undefined} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="date" label="Vence el día" error={e('date')}>
            <Input id="date" name="date" type="date" defaultValue={options.today} />
          </FormField>
          <FormField id="time" label="Hora" error={e('time')}>
            <Input id="time" name="time" type="time" defaultValue="18:00" step={900} />
          </FormField>
        </div>
        <Field>
          <FieldLabel id="priority-label">Prioridad</FieldLabel>
          <ToggleGroup type="single" variant="outline" value={priority} onValueChange={(value) => value && setPriority(value)} aria-labelledby="priority-label" className="w-full">
            {Object.entries(PRIORITIES).map(([value, label]) => (
              <ToggleGroupItem key={value} value={value} className="h-10 flex-1">
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
        <AgentField id="task-agent" options={options} />
        <FormField id="contactId" label="Contacto (opcional)">
          <SearchSelect
            id="contactId"
            name="contactId"
            options={options.contacts.map(contactOption)}
            search={searchContacts}
            defaultValue={options.defaultContactId}
            placeholder="Ninguno"
            searchPlaceholder="Buscá por nombre…"
            emptyText="No hay contactos con ese nombre."
            onValueChange={() => revalidate('contactId')}
          />
        </FormField>
        <FormField id="propertyId" label="Propiedad (opcional)">
          <SearchSelect
            id="propertyId"
            name="propertyId"
            options={options.properties.map(propertyOption)}
            search={searchProperties}
            defaultValue={options.defaultPropertyId}
            placeholder="Ninguna"
            searchPlaceholder="Buscá por título o código…"
            emptyText="No hay propiedades con eso."
            onValueChange={() => revalidate('propertyId')}
          />
        </FormField>
      </FieldGroup>
      <SubmitButton pendingLabel="Creando…">Crear tarea</SubmitButton>
    </form>
  );
}

/**
 * "Agendar visita" y "Nueva tarea": se abren en un panel (al costado en la compu, desde abajo en el
 * celular) sin salir de la agenda. Con ?agendar=1 se abre la visita y con ?tarea=1, la tarea.
 */
export function AgendaCreate({ options, openVisit, openTask }: { options: AgendaOptions; openVisit: boolean; openTask: boolean }) {
  const isMobile = useIsMobile();
  const [visit, setVisit] = useState(openVisit);
  const [task, setTask] = useState(openTask);
  const side = isMobile ? 'bottom' : 'right';
  // Al costado: ancho de formulario. Desde abajo (celular): todo el ancho, con alto máximo.
  const panel = isMobile ? 'max-h-[90dvh] overflow-y-auto' : 'overflow-y-auto sm:max-w-md';
  return (
    <div className="flex flex-wrap gap-2">
      <Sheet open={visit} onOpenChange={setVisit}>
        <SheetTrigger asChild>
          <Button>
            <CalendarPlus aria-hidden="true" />
            Agendar visita
          </Button>
        </SheetTrigger>
        <SheetContent side={side} className={panel}>
          <SheetHeader>
            <SheetTitle>Agendar una visita</SheetTitle>
            <SheetDescription>Te avisamos cuando falten menos de 24 horas.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <AppointmentForm options={options} onDone={() => setVisit(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <Sheet open={task} onOpenChange={setTask}>
        <SheetTrigger asChild>
          <Button variant="outline">
            <ListPlus aria-hidden="true" />
            Nueva tarea
          </Button>
        </SheetTrigger>
        <SheetContent side={side} className={panel}>
          <SheetHeader>
            <SheetTitle>Nueva tarea</SheetTitle>
            <SheetDescription>Si vence sin hacerse, te avisamos.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <TaskForm options={options} onDone={() => setTask(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

const VISIT_DONE = { done: 'Realizada', no_show: 'No asistió', cancelled: 'Cancelada' } as const;

/** Cerrar una visita (realizada, no asistió, cancelada) con "Deshacer", o reprogramarla. */
export function VisitActions({ id, name, date, time }: { id: string; name: string; date: string; time: string }) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function setStatus(status: keyof typeof VISIT_DONE | 'scheduled', undo = false) {
    startTransition(async () => {
      await setAppointmentStatusAction(data({ id, status }));
      if (undo) toast.success('Listo, la visita volvió a quedar agendada.');
      else if (status !== 'scheduled')
        toast.success(`Visita de ${name}: ${VISIT_DONE[status].toLowerCase()}.`, { action: { label: 'Deshacer', onClick: () => setStatus('scheduled', true) } });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button type="button" variant="outline" size="sm" className="h-9" disabled={pending} onClick={() => setStatus('done')}>
        <Check aria-hidden="true" />
        Realizada
      </Button>
      <Button type="button" variant="ghost" size="sm" className="h-9" disabled={pending} onClick={() => setStatus('no_show')}>
        <UserX aria-hidden="true" />
        No asistió
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="h-9" disabled={pending}>
            <CalendarClock aria-hidden="true" />
            Reprogramar
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72">
          <form
            className="grid gap-3"
            action={(form) => {
              startTransition(async () => {
                await rescheduleAppointmentAction(form);
                setOpen(false);
                toast.success(`Visita de ${name} reprogramada.`);
              });
            }}
          >
            <input type="hidden" name="id" value={id} />
            <p className="text-sm font-medium">Nuevo día y hora</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Día
                <Input name="date" type="date" defaultValue={date} required />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Hora
                <Input name="time" type="time" defaultValue={time} step={900} required />
              </label>
            </div>
            <Button type="submit" size="sm" disabled={pending}>
              Guardar
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      <Button type="button" variant="ghost" size="sm" className="h-9 text-muted-foreground" disabled={pending} onClick={() => setStatus('cancelled')}>
        <X aria-hidden="true" />
        Cancelar
      </Button>
    </div>
  );
}

/** Marcar una tarea como hecha o cancelarla, con "Deshacer". */
export function TaskActions({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  function setStatus(status: 'done' | 'cancelled' | 'pending', undo = false) {
    startTransition(async () => {
      await setTaskStatusAction(data({ id, status }));
      if (undo) toast.success('Listo, la tarea volvió a pendientes.');
      else if (status !== 'pending')
        toast.success(`“${title}”: ${status === 'done' ? 'hecha' : 'cancelada'}.`, { action: { label: 'Deshacer', onClick: () => setStatus('pending', true) } });
    });
  }
  return (
    <div className="flex gap-1">
      <Button type="button" variant="outline" size="sm" className="h-9" disabled={pending} onClick={() => setStatus('done')} aria-label={`Marcar “${title}” como hecha`}>
        <Check aria-hidden="true" />
        Hecha
      </Button>
      <Button type="button" variant="ghost" size="sm" className="h-9 text-muted-foreground" disabled={pending} onClick={() => setStatus('cancelled')} aria-label={`Cancelar “${title}”`}>
        Cancelar
      </Button>
    </div>
  );
}

