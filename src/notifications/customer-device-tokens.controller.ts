/**
 * Propuesta de notificaciones futura: registro de tokens conservado para
 * reactivar el push con otro orquestador (por ejemplo n8n).
 */
import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedCustomer } from '../auth/auth.types.js';
import { CurrentCustomer } from '../auth/decorators/current-customer.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { CustomerAuthGuard } from '../auth/guards/customer-auth.guard.js';
import { ZodBody } from '../common/zod/zod.decorators.js';
import { DeviceTokensService } from './device-tokens.service.js';
import {
  type RegisterDeviceTokenInput,
  registerDeviceTokenSchema,
} from './device-tokens.schemas.js';

/** `@Public()` bypasses the staff guard; the customer guard owns this realm. */
@ApiTags('device-tokens')
@ApiBearerAuth()
@Controller('customer/device-tokens')
@Public()
@UseGuards(CustomerAuthGuard)
export class CustomerDeviceTokensController {
  constructor(private readonly tokens: DeviceTokensService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Register this device for notifications about your appointments',
  })
  @ApiNoContentResponse()
  async register(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @ZodBody(registerDeviceTokenSchema) body: RegisterDeviceTokenInput,
  ): Promise<void> {
    await this.tokens.register({
      tenantId: null,
      ownerType: 'customer',
      ownerId: customer.id,
      ...body,
    });
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Unregister this device from customer notifications',
  })
  @ApiNoContentResponse()
  async unregister(
    @CurrentCustomer() customer: AuthenticatedCustomer,
    @ZodBody(registerDeviceTokenSchema) body: RegisterDeviceTokenInput,
  ): Promise<void> {
    await this.tokens.unregister({
      tenantId: null,
      ownerType: 'customer',
      ownerId: customer.id,
      ...body,
    });
  }
}
