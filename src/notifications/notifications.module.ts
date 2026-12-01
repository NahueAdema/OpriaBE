/**
 * Propuesta de notificaciones futura: módulo conservado para reactivar con
 * otro orquestador (por ejemplo n8n). Sin cron activo, nada dispara el worker.
 */
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger as PinoLogger } from 'nestjs-pino';
import type { Env } from '../config/env.js';
import { AppointmentNotificationsService } from './appointment-notifications.service.js';
import { CustomerDeviceTokensController } from './customer-device-tokens.controller.js';
import { DeviceTokensService } from './device-tokens.service.js';
import { ConsoleEmailProvider, EMAIL_PROVIDER } from './email.provider.js';
import { NotificationWorkerGuard } from './notification-worker.guard.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { ExpoPushProvider, PUSH_PROVIDER } from './push.provider.js';
import { SIGNED_LINKS, SignedLinksService } from './signed-links.js';
import { StaffDeviceTokensController } from './staff-device-tokens.controller.js';

@Module({
  controllers: [
    NotificationsController,
    StaffDeviceTokensController,
    CustomerDeviceTokensController,
  ],
  providers: [
    NotificationsService,
    AppointmentNotificationsService,
    DeviceTokensService,
    NotificationWorkerGuard,
    {
      provide: SIGNED_LINKS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new SignedLinksService(config),
    },
    {
      provide: EMAIL_PROVIDER,
      inject: [PinoLogger],
      useFactory: (logger: PinoLogger) => new ConsoleEmailProvider(logger),
    },
    {
      provide: PUSH_PROVIDER,
      inject: [ConfigService, PinoLogger],
      useFactory: (config: ConfigService<Env, true>, logger: PinoLogger) =>
        new ExpoPushProvider(config, logger),
    },
  ],
  exports: [
    NotificationsService,
    AppointmentNotificationsService,
    DeviceTokensService,
    SIGNED_LINKS,
    EMAIL_PROVIDER,
    PUSH_PROVIDER,
  ],
})
export class NotificationsModule {}
