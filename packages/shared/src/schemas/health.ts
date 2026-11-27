import { z } from 'zod';

export const serviceStatusSchema = z.enum(['up', 'down']);
export type ServiceStatus = z.infer<typeof serviceStatusSchema>;

export const healthCheckDetailSchema = z.object({
  status: serviceStatusSchema,
  latencyMs: z.number().nonnegative(),
  message: z.string().optional(),
});
export type HealthCheckDetail = z.infer<typeof healthCheckDetailSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  version: z.string(),
  environment: z.string(),
  timestamp: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  checks: z.object({
    database: healthCheckDetailSchema,
    redis: healthCheckDetailSchema,
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const livenessResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string(),
});
export type LivenessResponse = z.infer<typeof livenessResponseSchema>;
