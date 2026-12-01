/**
 * Propuesta de notificaciones futura: tokens conservados para reactivar el
 * push con otro orquestador (por ejemplo n8n). No generan envíos por sí solos.
 */
import { Injectable } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { deviceTokens, type DeviceToken } from '../database/schema/index.js';
import type { NotificationTx } from './notifications.service.js';

export type DeviceTokenOwnerType = 'customer' | 'staff';

export interface RegisterDeviceTokenRecord {
  tenantId: string | null;
  ownerType: DeviceTokenOwnerType;
  ownerId: string;
  token: string;
  platform: 'ios' | 'android';
}

/**
 * Expo push tokens. Customer tokens are global (customer accounts are not
 * tenant-scoped); staff tokens always carry the tenant from the JWT.
 */
@Injectable()
export class DeviceTokensService {
  constructor(private readonly database: DatabaseService) {}

  async register(
    input: RegisterDeviceTokenRecord,
    tx?: NotificationTx,
  ): Promise<void> {
    const db = tx ?? this.database.db;

    await db
      .insert(deviceTokens)
      .values(input)
      .onConflictDoUpdate({
        target: deviceTokens.token,
        set: {
          tenantId: input.tenantId,
          ownerType: input.ownerType,
          ownerId: input.ownerId,
          platform: input.platform,
          updatedAt: new Date(),
        },
      });
  }

  async unregister(
    input: {
      tenantId: string | null;
      ownerType: DeviceTokenOwnerType;
      ownerId: string;
      token: string;
    },
    tx?: NotificationTx,
  ): Promise<void> {
    const db = tx ?? this.database.db;

    await db
      .delete(deviceTokens)
      .where(
        and(
          eq(deviceTokens.ownerType, input.ownerType),
          eq(deviceTokens.ownerId, input.ownerId),
          eq(deviceTokens.token, input.token),
          input.tenantId
            ? eq(deviceTokens.tenantId, input.tenantId)
            : isNull(deviceTokens.tenantId),
        ),
      );
  }

  /** A guest booking has no customer id, so it can never receive a push. */
  async listForCustomer(
    tenantId: string,
    customerId: string | null,
    tx?: NotificationTx,
  ): Promise<DeviceToken[]> {
    if (!customerId) {
      return [];
    }

    const db = tx ?? this.database.db;

    return db
      .select()
      .from(deviceTokens)
      .where(
        and(
          eq(deviceTokens.ownerType, 'customer'),
          eq(deviceTokens.ownerId, customerId),
          or(
            isNull(deviceTokens.tenantId),
            eq(deviceTokens.tenantId, tenantId),
          ),
        ),
      );
  }

  async listForStaff(
    tenantId: string,
    tx?: NotificationTx,
  ): Promise<DeviceToken[]> {
    const db = tx ?? this.database.db;

    return db
      .select()
      .from(deviceTokens)
      .where(
        and(
          eq(deviceTokens.tenantId, tenantId),
          eq(deviceTokens.ownerType, 'staff'),
        ),
      );
  }
}
