import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Appointment,
  DeviceToken,
  NotificationPayload,
  Tenant,
} from '../database/schema/index.js';
import type { DeviceTokensService } from './device-tokens.service.js';
import {
  AppointmentNotificationsService,
  reminderAt,
} from './appointment-notifications.service.js';
import type {
  EnqueueNotificationInput,
  NotificationsService,
} from './notifications.service.js';
import type { SignedLinksService } from './signed-links.js';

const tenant = {
  id: 'e47c5d0d-6f3d-4bac-8e1e-2f2a3b4c5d6e',
  name: 'Estudio Opria',
  timezone: 'America/Argentina/Buenos_Aires',
  contactEmail: 'negocio@opria.test',
} as unknown as Tenant;

const startsAt = new Date('2026-12-01T13:00:00.000Z');

function appointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'd36b4c9c-5e2c-4a9b-9d0d-1e1f2a3b4c5d',
    tenantId: tenant.id,
    customerName: 'Ana',
    customerEmail: 'ana@example.com',
    serviceName: 'Corte',
    staffName: 'Sol',
    status: 'pending',
    statusReason: null,
    startsAt,
    createdAt: new Date('2026-11-20T10:00:00.000Z'),
    statusChangedAt: new Date('2026-11-25T10:00:00.000Z'),
    ...overrides,
  } as unknown as Appointment;
}

function harness() {
  const enqueue = vi.fn().mockResolvedValue(null);
  const cancel = vi.fn().mockResolvedValue(0);
  const actionUrl = vi.fn().mockReturnValue('https://api.test/cancel');
  const outbox = { enqueue, cancelPendingForAppointment: cancel };
  const links = { actionUrl };
  const listForCustomer = vi.fn().mockResolvedValue([]);
  const listForStaff = vi.fn().mockResolvedValue([]);
  const tokens = { listForCustomer, listForStaff };

  return {
    enqueue,
    cancel,
    listForCustomer,
    listForStaff,
    service: new AppointmentNotificationsService(
      outbox as unknown as NotificationsService,
      links as unknown as SignedLinksService,
      tokens as unknown as DeviceTokensService,
    ),
    inputs: () =>
      enqueue.mock.calls.map((call) => call[0] as EnqueueNotificationInput),
  };
}

describe('reminderAt', () => {
  it('uses wall-clock time in the tenant timezone, not a fixed 24 h offset', () => {
    // Spring-forward in America/New_York: the previous local morning is 23 real
    // hours before the appointment, not 24.
    const starts = new Date('2026-03-08T14:00:00.000Z');

    expect(reminderAt(starts, 'America/New_York', 1_440).toISOString()).toBe(
      '2026-03-07T15:00:00.000Z',
    );
    expect(reminderAt(starts, 'America/New_York', 120).toISOString()).toBe(
      '2026-03-08T12:00:00.000Z',
    );
  });

  it('keeps the tenant calendar date across a UTC day boundary', () => {
    const starts = new Date('2026-12-01T01:00:00.000Z');

    expect(
      reminderAt(starts, 'America/Argentina/Buenos_Aires', 1_440).toISOString(),
    ).toBe('2026-11-30T01:00:00.000Z');
  });
});

describe('AppointmentNotificationsService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('enqueues a confirmation and both reminders in the tenant timezone', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00.000Z'));
    const h = harness();

    await h.service.created(appointment(), tenant);

    const jobs = h.inputs();
    expect(jobs.map((job) => job.type)).toEqual([
      'appointment_confirmation',
      'appointment_reminder_24h',
      'appointment_reminder_2h',
    ]);
    expect(jobs[0].dedupeKey).toContain('appointment_confirmation');
    expect(jobs[1].scheduledAt?.toISOString()).toBe('2026-11-30T13:00:00.000Z');
    expect(jobs[1].dedupeKey).toBe(
      `${appointment().id}:appointment_reminder_24h:2026-11-30T13:00:00.000Z`,
    );
    expect(jobs[2].scheduledAt?.toISOString()).toBe('2026-12-01T11:00:00.000Z');
    expect((jobs[1].payload as NotificationPayload).timezone).toBe(
      tenant.timezone,
    );
  });

  it('does not enqueue anything without a customer email', async () => {
    const h = harness();

    await h.service.created(appointment({ customerEmail: null }), tenant);

    expect(h.enqueue).not.toHaveBeenCalled();
  });

  it('cancels pending reminders and notifies both sides on cancellation', async () => {
    const h = harness();

    await h.service.statusChanged(
      appointment({ status: 'cancelled', statusReason: 'Pedido del cliente' }),
      tenant,
      'cancelled',
      'Pedido del cliente',
    );

    expect(h.cancel).toHaveBeenCalledWith(
      appointment().id,
      ['appointment_reminder_24h', 'appointment_reminder_2h'],
      undefined,
    );
    expect(h.inputs().map((job) => job.type)).toEqual([
      'appointment_cancelled',
      'appointment_cancelled_business',
    ]);
    expect(h.inputs()[1].recipient).toBe('negocio@opria.test');
  });

  it('notifies the customer when the business confirms the request', async () => {
    const h = harness();

    await h.service.statusChanged(
      appointment({ status: 'confirmed' }),
      tenant,
      'confirmed',
      null,
    );

    expect(h.cancel).not.toHaveBeenCalled();
    expect(h.inputs().map((job) => job.type)).toEqual([
      'appointment_confirmed',
    ]);
  });

  it('enqueues a push per registered device without duplicating the email job', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00.000Z'));
    const h = harness();
    const token = {
      token: 'ExpoPushToken[customer-device]',
    } as DeviceToken;
    h.listForCustomer.mockResolvedValue([token]);
    h.listForStaff.mockResolvedValue([]);

    await h.service.created(appointment({ customerId: 'customer-1' }), tenant);

    const pushes = h.inputs().filter((job) => job.channel === 'push');
    expect(pushes).toHaveLength(3);
    expect(pushes.map((job) => job.type)).toEqual([
      'appointment_confirmation',
      'appointment_reminder_24h',
      'appointment_reminder_2h',
    ]);
    expect(pushes[0]).toMatchObject({
      recipient: token.token,
      payload: { audience: 'customer', deepLink: '/' },
    });
    expect(pushes[0].dedupeKey).toContain(':push:');
    expect(h.inputs().filter((job) => job.channel !== 'push')).toHaveLength(3);
  });

  it('notifies the team when a guest booking has no email', async () => {
    const h = harness();
    h.listForStaff.mockResolvedValue([
      { token: 'ExpoPushToken[staff-device]' } as DeviceToken,
    ]);

    await h.service.created(appointment({ customerEmail: null }), tenant);

    expect(h.inputs().map((job) => job.type)).toEqual([
      'appointment_confirmation',
    ]);
    expect(h.inputs()[0]).toMatchObject({
      channel: 'push',
      recipient: 'ExpoPushToken[staff-device]',
      payload: { audience: 'staff', deepLink: '/staff' },
    });
    expect(h.listForCustomer).not.toHaveBeenCalled();
  });

  it('sends business notifications to staff devices with the agenda deep link', async () => {
    const h = harness();
    h.listForStaff.mockResolvedValueOnce([
      { token: 'ExpoPushToken[staff-device]' } as DeviceToken,
    ]);

    await h.service.statusChanged(
      appointment({ status: 'cancelled' }),
      tenant,
      'cancelled',
      null,
    );

    const pushes = h.inputs().filter((job) => job.channel === 'push');
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({
      type: 'appointment_cancelled_business',
      recipient: 'ExpoPushToken[staff-device]',
      payload: { audience: 'staff', deepLink: '/staff' },
    });
    expect(h.listForCustomer).toHaveBeenCalledWith(
      tenant.id,
      appointment().customerId ?? null,
      undefined,
    );
  });

  it('pushes staff business events even without a tenant contact email', async () => {
    const h = harness();
    h.listForStaff.mockResolvedValue([
      { token: 'ExpoPushToken[staff-device]' } as DeviceToken,
    ]);
    const tenantWithoutEmail = {
      ...tenant,
      contactEmail: null,
    } as unknown as Tenant;

    await h.service.statusChanged(
      appointment({ status: 'cancelled' }),
      tenantWithoutEmail,
      'cancelled',
      null,
    );

    expect(h.inputs().filter((job) => job.channel === 'push')).toMatchObject([
      {
        type: 'appointment_cancelled_business',
        payload: { audience: 'staff', deepLink: '/staff' },
      },
    ]);
    expect(h.inputs().filter((job) => job.channel !== 'push')).toHaveLength(1);
  });
});
