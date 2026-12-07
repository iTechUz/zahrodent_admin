import { useEffect, useMemo, useState } from 'react';
import { CancelReasonDialog } from './BookingStatusDialogs';
import { PatientNameLabel } from '@/shared/components/PatientNameLabel';
import { resolvePatientRef } from '@/shared/lib/patient-ref';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { TimePicker } from '@/components/ui/time-picker';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  BOOKING_SOURCES,
  BOOKING_SOURCE_LABELS,
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
} from '@/shared/constants';
import { Booking, Patient, Doctor, BookingSource, BookingStatus } from '@/shared/types';
import { StatusBadge, SourceBadge } from '@/shared/components/StatusBadge';
import { BookingSchema, makeBookingFormSchema } from '@/shared/lib/validation';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { doctorSelectOptions } from '@/shared/components/doctorOptions';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Service } from '@/shared/types';
import * as z from 'zod';
import { clinicToday } from '@/shared/lib/date-utils';
import { clinicTimeNow } from '../lib/calendar-grid';

type BookingFormValues = z.infer<typeof BookingSchema>;
type BookingFormInput = Omit<BookingFormValues, 'patientId'> & {
  patientId?: string;
  lastName?: string;
  firstName?: string;
  phone?: string;
};

/** New-patient data typed into the booking form (Familiya, Ism, Telefon). */
export interface NewPatientInput {
  firstName: string;
  lastName: string;
  phone: string;
}

/** Prefill for "new booking" (e.g. a clicked calendar slot). */
export interface BookingPrefill {
  date?: string;
  time?: string;
  doctorId?: string;
}

const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');

/** An existing patient with the same phone and the same name (siblings may share a phone — they differ by name). */
export function findPatientMatch(
  patients: Pick<Patient, 'id' | 'firstName' | 'lastName' | 'phone'>[],
  input: NewPatientInput,
): Pick<Patient, 'id' | 'firstName' | 'lastName' | 'phone'> | undefined {
  return patients.find(
    (p) =>
      p.phone.replace(/\D/g, '') === input.phone.replace(/\D/g, '') &&
      norm(p.firstName) === norm(input.firstName) &&
      norm(p.lastName) === norm(input.lastName),
  );
}

export const PAST_BOOKING_DATE_ERROR = "O'tgan sanaga qabul yozib bo'lmaydi";

/** New bookings can't be in the past (backend 400); editing an existing past booking is allowed. */
export function pastBookingDateError(date: string, isEdit: boolean, today: string = clinicToday()): string | null {
  return !isEdit && !!date && date < today ? PAST_BOOKING_DATE_ERROR : null;
}

export const PAST_BOOKING_TIME_ERROR = "O'tib ketgan vaqtga qabul yozib bo'lmaydi";

/** Statuses that hold a real upcoming visit — the backend rejects these in the past. */
const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'confirmed'];

/**
 * Mirrors the backend: an active (pending/confirmed) booking can't start before now in Tashkent.
 * Creating: always checked. Editing: only when the date or time was changed (an old booking can still be edited).
 */
export function pastBookingTimeError(
  v: { date?: string; time?: string; status?: BookingStatus },
  editing: Pick<Booking, 'date' | 'time'> | null,
  today: string = clinicToday(),
  nowTime: string = clinicTimeNow(),
): string | null {
  if (!v.date || !v.time || !ACTIVE_STATUSES.includes(v.status)) return null;
  if (editing && editing.date === v.date && editing.time.slice(0, 5) === v.time.slice(0, 5)) return null;
  const past = v.date < today || (v.date === today && v.time.slice(0, 5) < nowTime);
  return past ? PAST_BOOKING_TIME_ERROR : null;
}

/** Cancelling an existing booking through the edit form must collect a reason first (backend requires statusReason). */
export function needsCancelReason(editing: Pick<Booking, 'status'> | null, nextStatus: BookingStatus): boolean {
  return !!editing && editing.status !== 'cancelled' && nextStatus === 'cancelled';
}

interface BookingFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Booking | null;
  patients: Patient[];
  doctors: Doctor[];
  services: Service[];
  onSave: (data: BookingFormValues, statusReason?: string, newPatient?: NewPatientInput) => void;
  isPending?: boolean;
  /** Date / time / doctor to start a new booking with (clicked calendar slot). */
  prefill?: BookingPrefill | null;
}

export const BookingForm = ({ 
  open, 
  onOpenChange, 
  editing, 
  patients, 
  doctors, 
  services,
  onSave,
  isPending = false,
  prefill,
}: BookingFormProps) => {
  const isEdit = !!editing;
  const schema = useMemo(() => makeBookingFormSchema(isEdit), [isEdit]);
  const emptyValues = (): BookingFormInput => ({
    lastName: '',
    firstName: '',
    phone: '',
    patientId: '',
    doctorId: prefill?.doctorId ?? '',
    serviceId: '',
    date: prefill?.date ?? '',
    time: prefill?.time ?? '',
    source: 'walk-in',
    status: 'pending',
    notes: '',
  });
  const form = useForm<BookingFormInput>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });

  useEffect(() => {
    if (editing) {
      form.reset({
        lastName: '',
        firstName: '',
        phone: '',
        patientId: editing.patientId,
        doctorId: editing.doctorId,
        serviceId: editing.serviceId || '',
        date: editing.date,
        time: editing.time,
        source: editing.source,
        status: editing.status,
        notes: editing.notes || '',
      });
    } else {
      form.reset(emptyValues());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- emptyValues only reads `prefill`
  }, [editing, form, open, prefill]);

  const today = clinicToday();
  const nowTime = clinicTimeNow();
  const [watchedDate, watchedStatus] = form.watch(['date', 'status']);
  // "now" is the lower bound only for an active booking on today's date
  const minTime = watchedDate === today && ACTIVE_STATUSES.includes(watchedStatus) ? nowTime : undefined;
  // cancelling via the edit form needs a reason (backend: statusReason required) → ask before saving
  const [pendingCancel, setPendingCancel] = useState<BookingFormValues | null>(null);
  useEffect(() => {
    if (!open) setPendingCancel(null);
  }, [open]);

  const handleSubmit = (input: BookingFormInput) => {
    const { lastName = '', firstName = '', phone = '', patientId = '', ...rest } = input;
    const values: BookingFormValues = { ...rest, patientId };
    // backend rejects new bookings in the past (400) — catch it before the request
    const dateError = pastBookingDateError(values.date, !!editing, today);
    if (dateError) {
      form.setError('date', { message: dateError });
      return;
    }
    const timeError = pastBookingTimeError(values, editing, today, clinicTimeNow());
    if (timeError) {
      form.setError('time', { message: timeError });
      return;
    }
    if (needsCancelReason(editing, values.status)) {
      setPendingCancel(values);
      return;
    }
    if (editing) {
      onSave(values);
      return;
    }
    const typed: NewPatientInput = { firstName: firstName.trim(), lastName: lastName.trim(), phone };
    const match = findPatientMatch(patients, typed);
    if (match) onSave({ ...values, patientId: match.id });
    else onSave(values, undefined, typed);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Qabulni tahrirlash" : "Yangi qabul yaratish"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 pt-4">
            {isEdit ? (
              <FormField
                control={form.control}
                name="patientId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bemor <span className="text-destructive">*</span></FormLabel>
                    <FormControl>
                      <SearchableSelect
                        options={patients.map(p => ({ value: p.id, label: `${p.firstName} ${p.lastName} (${p.phone})` }))}
                        value={field.value}
                        onValueChange={field.onChange}
                        placeholder="Bemorni tanlang"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <>
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Familiya <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <Input placeholder="Valiyev" autoComplete="off" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ism <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <Input placeholder="Ali" autoComplete="off" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefon raqam <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <PhoneInput value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            <FormField
              control={form.control}
              name="doctorId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Shifokor <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <SearchableSelect
                      options={doctorSelectOptions(doctors)}
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder="Shifokorni tanlang"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="serviceId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Xizmat (ixtiyoriy)</FormLabel>
                  <FormControl>
                    <SearchableSelect
                      options={services.map(s => ({ value: s.id, label: `${s.name} (${s.price} so'm)` }))}
                      value={field.value || ''}
                      onValueChange={field.onChange}
                      placeholder="Xizmatni tanlang"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sana <span className="text-destructive">*</span></FormLabel>
                    <FormControl>
                      <DatePicker min={editing ? undefined : today} value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="time"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vaqt <span className="text-destructive">*</span></FormLabel>
                    <FormControl>
                      <TimePicker min={minTime} value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="source"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Manba</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {BOOKING_SOURCES.map((s) => (
                        <SelectItem key={s} value={s}>{BOOKING_SOURCE_LABELS[s as BookingSource]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Holat</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {BOOKING_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {BOOKING_STATUS_LABELS[s as BookingStatus]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Izoh</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Qabul bo‘yicha izoh..." rows={3} className="resize-none" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" disabled={isPending}>
              {editing ? "Yangilash" : "Yaratish"}
            </Button>
          </form>
        </Form>
      </DialogContent>
      <CancelReasonDialog
        open={!!pendingCancel}
        onOpenChange={(o) => !o && setPendingCancel(null)}
        onConfirm={(reason) => {
          if (pendingCancel) onSave(pendingCancel, reason);
          setPendingCancel(null);
        }}
      />
    </Dialog>
  );
};

interface BookingDetailsProps {
  booking: Booking | null;
  onClose: () => void;
  patients: Patient[];
  doctors: Doctor[];
}

export const BookingDetails = ({ booking, onClose, patients, doctors }: BookingDetailsProps) => {
  if (!booking) return null;

  const patient = resolvePatientRef(booking, patients);
  const doctor = doctors.find((d) => d.id === booking.doctorId);

  return (
    <Dialog open={!!booking} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Qabul tafsilotlari</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Bemor</span>
            <PatientNameLabel className="font-medium" patient={patient} />
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Shifokor</span>
            <span className="font-medium">{doctor ? `${doctor.firstName} ${doctor.lastName}` : '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Sana</span>
            <span>{booking.date} — {booking.time}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Manba</span>
            <SourceBadge source={booking.source} />
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Holat</span>
            <StatusBadge status={booking.status} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
