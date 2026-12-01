import { z } from 'zod';

export const deviceTokenPlatformSchema = z.enum(['ios', 'android']);

export const registerDeviceTokenSchema = z.object({
  token: z
    .string()
    .min(20)
    .max(512)
    .regex(/^ExpoPushToken\[.+\]$/, 'Use a valid Expo push token'),
  platform: deviceTokenPlatformSchema,
});

export type RegisterDeviceTokenInput = z.infer<
  typeof registerDeviceTokenSchema
>;
