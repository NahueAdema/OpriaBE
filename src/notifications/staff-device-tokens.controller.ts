/**
 * Propuesta de notificaciones futura: registro de tokens conservado para
 * reactivar el push con otro orquestador (por ejemplo n8n).
 */
import { Controller, Delete, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ZodBody } from '../common/zod/zod.decorators.js';
import { DeviceTokensService } from './device-tokens.service.js';
import {
  type RegisterDeviceTokenInput,
  registerDeviceTokenSchema,
} from './device-tokens.schemas.js';

/** Staff tokens are always scoped to the tenant carried by the staff JWT. */
@ApiTags('device-tokens')
@ApiBearerAuth()
@Controller('device-tokens')
export class StaffDeviceTokensController {
  constructor(private readonly tokens: DeviceTokensService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Register this device for staff push notifications',
  })
  @ApiNoContentResponse()
  async register(
    @CurrentUser() user: AuthenticatedUser,
    @ZodBody(registerDeviceTokenSchema) body: RegisterDeviceTokenInput,
  ): Promise<void> {
    await this.tokens.register({
      tenantId: user.tenantId,
      ownerType: 'staff',
      ownerId: user.id,
      ...body,
    });
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Unregister this device from staff push notifications',
  })
  @ApiNoContentResponse()
  async unregister(
    @CurrentUser() user: AuthenticatedUser,
    @ZodBody(registerDeviceTokenSchema) body: RegisterDeviceTokenInput,
  ): Promise<void> {
    await this.tokens.unregister({
      tenantId: user.tenantId,
      ownerType: 'staff',
      ownerId: user.id,
      ...body,
    });
  }
}
