/**
 * Propuesta de notificaciones futura: proveedor push conservado para reactivar
 * con otro orquestador (por ejemplo n8n). Sin cron, no se envían push.
 */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger as PinoLogger } from 'nestjs-pino';
import type { Env } from '../config/env.js';

export const PUSH_PROVIDER = Symbol('PUSH_PROVIDER');

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface PushProvider {
  send(message: PushMessage): Promise<void>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type ExpoSendResponse = {
  errors?: { code?: string; message?: string }[];
  data?: { status?: string; message?: string }[];
};

/** Sends one Expo push token message. Retries stay in the durable outbox. */
@Injectable()
export class ExpoPushProvider implements PushProvider {
  private readonly accessToken: string | undefined;

  constructor(
    config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.accessToken = config.get<string>('EXPO_PUSH_ACCESS_TOKEN');
  }

  async send(message: PushMessage): Promise<void> {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        ...(this.accessToken
          ? { authorization: `Bearer ${this.accessToken}` }
          : {}),
      },
      body: JSON.stringify({
        to: message.to,
        title: message.title,
        body: message.body,
        data: message.data,
        sound: 'default',
      }),
    });
    const payload = (await response.json()) as ExpoSendResponse;
    const error =
      payload.errors
        ?.map((item) => item.message ?? item.code ?? 'unknown')
        .join('; ') ??
      payload.data?.find((item) => item.status === 'error')?.message;

    if (!response.ok || error) {
      throw new Error(
        error ?? `Expo push service responded ${response.status}`,
      );
    }

    this.logger.debug({ to: message.to }, 'push notification sent');
  }
}
