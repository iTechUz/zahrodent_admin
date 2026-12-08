import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { BOOKING_SOURCES, BOOKING_SOURCE_LABELS } from '@/shared/constants';
import { Patient, BookingSource } from '@/shared/types';
import { PatientDialogSchema, PatientFormValues } from '@/shared/lib/validation';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useQuery } from '@tanstack/react-query';
import { doctorsApi, patientsApi } from '@/lib/api/endpoints';
import { fetchAllPages } from '@/lib/api/helpers';
import { queryKeys } from '@/lib/api/query-keys';
import { doctorSelectOptions } from '@/shared/components/doctorOptions';
import { patientBirthYear } from '@/shared/lib/patient-age';
import * as z from 'zod';

type PatientDialogValues = z.infer<typeof PatientDialogSchema>;
type PatientDialogInput = z.input<typeof PatientDialogSchema>;

const emptyValues = (): PatientDialogInput => ({
  lastName: '',
  firstName: '',
  phone: '',
  birthYear: '',
  workplace: '',
  address: '',
  assignedDoctorId: '',
  source: 'walk-in',
  notes: '',
});

interface PatientFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Patient | null;
  onSave: (data: PatientFormValues) => void;
  isPending?: boolean;
}

export const PatientForm = ({ open, onOpenChange, editing, onSave, isPending = false }: PatientFormProps) => {
  const form = useForm<PatientDialogInput>({
    resolver: zodResolver(PatientDialogSchema),
    defaultValues: emptyValues(),
  });

  const { data: doctorsData } = useQuery({
    queryKey: queryKeys.doctorsLookup(),
    queryFn: () => fetchAllPages(doctorsApi.list),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  // list rows may not carry assignedDoctorId — the detail endpoint does
  const { data: detail } = useQuery({
    queryKey: queryKeys.patient(editing?.id ?? ''),
    queryFn: () => patientsApi.get(editing!.id),
    enabled: open && !!editing?.id && editing.assignedDoctorId === undefined,
  });
  const assignedDoctorId = editing?.assignedDoctorId ?? detail?.assignedDoctorId ?? '';

  const doctorOptions = doctorSelectOptions(doctorsData?.data || []);

  useEffect(() => {
    if (editing) {
      form.reset({
        lastName: editing.lastName,
        firstName: editing.firstName,
        phone: editing.phone,
        birthYear: patientBirthYear(editing) ?? '',
        workplace: editing.workplace || '',
        address: editing.address || '',
        assignedDoctorId: assignedDoctorId || '',
        source: editing.source,
        notes: editing.notes || '',
      });
    } else {
      form.reset(emptyValues());
    }
  }, [editing, form, open, assignedDoctorId]);

  const handleSubmit = (values: PatientDialogValues) => {
    const { birthYear, ...rest } = values;
    onSave({
      ...rest,
      // age stays for backends/readers that still use it; birthYear is the source of truth
      age: new Date().getFullYear() - birthYear,
      birthYear,
    } as PatientFormValues);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Bemorni tahrirlash" : "Yangi bemor qo'shish"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="lastName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Familiya *</FormLabel>
                    <FormControl>
                      <Input placeholder="Valiyev" autoComplete="off" {...field} />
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
                    <FormLabel>Ism *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ali" autoComplete="off" {...field} />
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
                    <FormLabel>Telefon *</FormLabel>
                    <FormControl>
                      <PhoneInput {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="birthYear"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tug'ilgan yili *</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="1995" {...field} value={field.value != null ? String(field.value) : ''} onChange={e => field.onChange(e.target.value)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="workplace"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Ish joyi *</FormLabel>
                    <FormControl>
                      <Input placeholder="Masalan: Zavod, Maktab" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="assignedDoctorId"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Shifokor (mas'ul/davolovchi)</FormLabel>
                    <FormControl>
                      <SearchableSelect
                        options={doctorOptions}
                        value={field.value}
                        onValueChange={field.onChange}
                        placeholder="Shifokorni tanlang"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Rest is filled in later via edit */}
              {editing && (
                <>
                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem className="col-span-2">
                        <FormLabel>Manzil</FormLabel>
                        <FormControl>
                          <Input placeholder="Masalan: Toshkent sh., Chilonzor" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="source"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Manba</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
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
                </>
              )}
            </div>

            {editing && (
              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Izoh</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Bemor haqida qo'shimcha ma'lumot..."
                        className="min-h-[100px]"
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <Button type="submit" className="w-full h-11 text-base font-semibold" disabled={isPending}>
              {editing ? "Yangilash" : "Qo'shish"}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
