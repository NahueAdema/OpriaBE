import {
  index,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { appSchema } from './schema.js';
import { tenants } from './tenants.js';

export const deviceTokenOwnerType = appSchema.enum('device_token_owner_type', [
  'customer',
  'staff',
]);

/**
 * Expo push tokens. Customers and staff are separate auth realms, so the
 * owner type disambiguates the polymorphic `owner_id`.
 */
export const deviceTokens = appSchema.table(
  'device_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Customers are global accounts; only staff tokens belong to a tenant. */
    tenantId: uuid('tenant_id').references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    ownerType: deviceTokenOwnerType('owner_type').notNull(),
    ownerId: uuid('owner_id').notNull(),
    token: varchar('token', { length: 512 }).notNull(),
    platform: varchar('platform', { length: 16 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex('device_tokens_token_uq').on(table.token),
    index('device_tokens_owner_idx').on(
      table.tenantId,
      table.ownerType,
      table.ownerId,
    ),
    index('device_tokens_tenant_idx').on(table.tenantId),
  ],
);

export type DeviceToken = typeof deviceTokens.$inferSelect;
export type NewDeviceToken = typeof deviceTokens.$inferInsert;
