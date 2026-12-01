import { z } from 'zod';
import {
  appointmentStatus,
  serviceDepositType,
} from '../database/schema/index.js';

const timeSchema = z.iso.datetime({ offset: true });

export const customerAppointmentSchema = z.object({
  id: z.uuid(),
  status: z.enum(appointmentStatus.enumValues),
  /** Needed to request availability when the customer reschedules. */
  serviceId: z.uuid(),
  startsAt: timeSchema,
  endsAt: timeSchema,
  serviceName: z.string(),
  staffName: z.string(),
  priceCents: z.number().int(),
  depositType: z.enum(serviceDepositType.enumValues),
  depositValue: z.number().int(),
  notes: z.string().nullable(),
  createdAt: timeSchema,
  /** Computed from the business policy at read time. */
  canCancel: z.boolean(),
  cancellationHours: z.number().int(),
  business: z.object({
    name: z.string(),
    slug: z.string(),
    city: z.string().nullable(),
    address: z.string().nullable(),
    logoUrl: z.string().nullable(),
    timezone: z.string(),
  }),
});

export const customerAppointmentListSchema = z.object({
  items: z.array(customerAppointmentSchema),
  total: z.number().int(),
});

export const listCustomerAppointmentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const customerAppointmentIdParamsSchema = z.object({ id: z.uuid() });

export const customerRescheduleSchema = z.object({
  startsAt: timeSchema.describe('New ISO 8601 instant with offset or Z'),
  reason: z.string().trim().max(500).optional(),
});

export const createCustomerAppointmentSchema = z.object({
  businessSlug: z.string().trim().min(1).max(63),
  serviceId: z.uuid(),
  startsAt: timeSchema,
  notes: z.string().trim().max(500).optional(),
});

export type CustomerAppointment = z.infer<typeof customerAppointmentSchema>;
export type CustomerAppointmentList = z.infer<
  typeof customerAppointmentListSchema
>;
export type ListCustomerAppointmentsQuery = z.infer<
  typeof listCustomerAppointmentsQuerySchema
>;
export type CustomerAppointmentIdParams = z.infer<
  typeof customerAppointmentIdParamsSchema
>;
export type CustomerRescheduleInput = z.infer<typeof customerRescheduleSchema>;
export type CreateCustomerAppointmentInput = z.infer<
  typeof createCustomerAppointmentSchema
>;
