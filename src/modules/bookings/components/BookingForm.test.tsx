import { PAST_BOOKING_DATE_ERROR, PAST_BOOKING_TIME_ERROR, assignedDoctorFor, needsCancelReason, pastBookingDateError, pastBookingTimeError } from './BookingForm';
import { BookingSchema } from '@/shared/lib/validation';

describe('pastBookingDateError', () => {
  it('rejects a new booking before today (backend returns 400)', () => {
    expect(pastBookingDateError('2026-06-16', false, '2026-06-17')).toBe(PAST_BOOKING_DATE_ERROR);
  });

  it('allows today and future dates', () => {
    expect(pastBookingDateError('2026-06-17', false, '2026-06-17')).toBeNull();
    expect(pastBookingDateError('2026-07-01', false, '2026-06-17')).toBeNull();
  });

  it('editing an existing (past) booking is allowed', () => {
    expect(pastBookingDateError('2026-01-01', true, '2026-06-17')).toBeNull();
  });

  it('defaults "today" to the Tashkent date', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-16T19:30:00Z')); // 00:30 on 06-17 in Tashkent
    expect(pastBookingDateError('2026-06-16', false)).toBe(PAST_BOOKING_DATE_ERROR);
    expect(pastBookingDateError('2026-06-17', false)).toBeNull();
    vi.useRealTimers();
  });
});

describe('needsCancelReason', () => {
  it('asks for a reason only when an existing booking is switched to cancelled', () => {
    expect(needsCancelReason({ status: 'pending' }, 'cancelled')).toBe(true);
    expect(needsCancelReason({ status: 'cancelled' }, 'cancelled')).toBe(false);
    expect(needsCancelReason({ status: 'pending' }, 'confirmed')).toBe(false);
    expect(needsCancelReason(null, 'cancelled')).toBe(false);
  });
});

describe('BookingSchema', () => {
  const base = { doctorId: 'd1', date: '2026-07-01', time: '10:00', source: 'walk-in', status: 'pending' } as const;
  it('a patient picked from the list is required (create and edit alike)', () => {
    const r = BookingSchema.safeParse({ ...base, patientId: '' });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues.map((i) => i.path[0])).toEqual(['patientId']);
    expect(BookingSchema.safeParse({ ...base, patientId: 'p1' }).success).toBe(true);
  });
});

describe('pastBookingTimeError', () => {
  const today = '2026-06-17';
  const now = '11:30';
  const v = (date: string, time: string, status: 'pending' | 'confirmed' | 'completed' = 'pending') => ({ date, time, status });

  it('rejects a new active booking earlier today', () => {
    expect(pastBookingTimeError(v(today, '11:00'), null, today, now)).toBe(PAST_BOOKING_TIME_ERROR);
    expect(pastBookingTimeError(v(today, '11:25', 'confirmed'), null, today, now)).toBe(PAST_BOOKING_TIME_ERROR);
  });

  it('allows now and later today, and future dates', () => {
    expect(pastBookingTimeError(v(today, '11:30'), null, today, now)).toBeNull();
    expect(pastBookingTimeError(v(today, '15:00'), null, today, now)).toBeNull();
    expect(pastBookingTimeError(v('2026-06-18', '08:00'), null, today, now)).toBeNull();
  });

  it('ignores non-active statuses (like the backend)', () => {
    expect(pastBookingTimeError(v(today, '09:00', 'completed'), null, today, now)).toBeNull();
  });

  it('editing: unchanged past date/time is fine, moving into the past is not', () => {
    const editing = { date: today, time: '09:00' };
    expect(pastBookingTimeError(v(today, '09:00'), editing, today, now)).toBeNull();
    expect(pastBookingTimeError(v(today, '10:00'), editing, today, now)).toBe(PAST_BOOKING_TIME_ERROR);
    expect(pastBookingTimeError(v('2026-06-10', '09:00'), editing, today, now)).toBe(PAST_BOOKING_TIME_ERROR);
  });
});

describe('assignedDoctorFor', () => {
  const patients = [{ id: 'p1', assignedDoctorId: 'd1' }, { id: 'p2', assignedDoctorId: null }, { id: 'p3', assignedDoctorId: 'gone' }];
  const doctors = [{ id: 'd1' }, { id: 'd2' }];

  it("selects the patient's assigned doctor", () => {
    expect(assignedDoctorFor('p1', patients, doctors)).toBe('d1');
  });

  it('nothing when the patient has no doctor or that doctor is not in the list', () => {
    expect(assignedDoctorFor('p2', patients, doctors)).toBeNull();
    expect(assignedDoctorFor('p3', patients, doctors)).toBeNull();
  });

  it('keeps the doctor of a clicked calendar slot', () => {
    expect(assignedDoctorFor('p1', patients, doctors, 'd2')).toBeNull();
  });
});
