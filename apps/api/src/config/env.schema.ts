import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const booleanFromEnv = (defaultValue: boolean) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return defaultValue;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return defaultValue;
  }, z.boolean());

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    API_PREFIX: z.string().trim().min(1).default('api/v1'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('debug'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://agora:agora_dev_password@localhost:5432/agora_campus?schema=public'),
    REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    JWT_ACCESS_SECRET: z
      .string()
      .min(16)
      .default('dev-agora-access-secret-change-me-32chars'),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(2).default('15m'),
    JWT_REFRESH_SECRET: z
      .string()
      .min(16)
      .default('dev-agora-refresh-secret-change-me-32chars'),
    JWT_REFRESH_EXPIRES_IN: z.string().trim().min(2).default('7d'),
    COOKIE_DOMAIN: optionalNonEmptyString,
    COOKIE_SECURE: booleanFromEnv(false),
    DEMO_MODE: booleanFromEnv(true),
    S3_ENDPOINT: z.string().trim().min(1).default('http://localhost:9000'),
    S3_REGION: z.string().trim().min(1).default('us-east-1'),
    S3_BUCKET: z.string().trim().min(1).default('agora-campus'),
    S3_ACCESS_KEY: z.string().trim().min(1).default('minioadmin'),
    S3_SECRET_KEY: z.string().trim().min(1).default('minioadmin'),
    S3_FORCE_PATH_STYLE: booleanFromEnv(true),
  })
  .transform((env) => ({
    ...env,
    // Never expose demo shortcuts in production regardless of env flag.
    DEMO_MODE: env.NODE_ENV === 'production' ? false : env.DEMO_MODE,
  }));

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}
