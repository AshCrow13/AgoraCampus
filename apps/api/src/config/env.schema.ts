import { z } from 'zod';

export const DEV_JWT_ACCESS_SECRET = 'dev-agora-access-secret-change-me-32chars';
export const DEV_JWT_REFRESH_SECRET = 'dev-agora-refresh-secret-change-me-32chars';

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

const optionalBooleanFromEnv = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.toLowerCase() === 'true';
  return undefined;
}, z.boolean().optional());

function isPlaceholderSecret(secret: string): boolean {
  const normalized = secret.trim().toLowerCase();
  return (
    secret === DEV_JWT_ACCESS_SECRET ||
    secret === DEV_JWT_REFRESH_SECRET ||
    normalized.startsWith('change-me') ||
    normalized.startsWith('dev-')
  );
}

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
    JWT_ACCESS_SECRET: z.string().min(16).default(DEV_JWT_ACCESS_SECRET),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(2).default('15m'),
    JWT_REFRESH_SECRET: z.string().min(16).default(DEV_JWT_REFRESH_SECRET),
    JWT_REFRESH_EXPIRES_IN: z.string().trim().min(2).default('7d'),
    COOKIE_DOMAIN: optionalNonEmptyString,
    COOKIE_SECURE: booleanFromEnv(false),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    DEMO_MODE: booleanFromEnv(true),
    ALLOW_SHOWCASE_DEMO: booleanFromEnv(false),
    SWAGGER_ENABLED: optionalBooleanFromEnv,
    S3_ENDPOINT: z.string().trim().min(1).default('http://localhost:9000'),
    S3_REGION: z.string().trim().min(1).default('us-east-1'),
    S3_BUCKET: z.string().trim().min(1).default('agora-campus'),
    S3_ACCESS_KEY: z.string().trim().min(1).default('minioadmin'),
    S3_SECRET_KEY: z.string().trim().min(1).default('minioadmin'),
    S3_FORCE_PATH_STYLE: booleanFromEnv(true),
    SMTP_HOST: z.string().trim().min(1).default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    SMTP_SECURE: booleanFromEnv(false),
    SMTP_USER: optionalNonEmptyString,
    SMTP_PASS: optionalNonEmptyString,
    SMTP_FROM: z.string().trim().min(1).default('Agora Campus <no-reply@agoracampus.local>'),
  })
  .transform((env) => ({
    ...env,
    // Never expose demo shortcuts in production unless ALLOW_SHOWCASE_DEMO=true is explicitly set.
    DEMO_MODE:
      env.NODE_ENV === 'production' ? env.DEMO_MODE && env.ALLOW_SHOWCASE_DEMO : env.DEMO_MODE,
    SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
  }))
  .superRefine((env, ctx) => {
    if (env.COOKIE_SAME_SITE === 'none' && !env.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SAME_SITE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is none',
      });
    }

    if (env.NODE_ENV !== 'production') {
      return;
    }

    if (isPlaceholderSecret(env.JWT_ACCESS_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'Must not use default or placeholder development secret in production',
      });
    }

    if (isPlaceholderSecret(env.JWT_REFRESH_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'Must not use default or placeholder development secret in production',
      });
    }

    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET in production',
      });
    }

    if (env.S3_ACCESS_KEY === 'minioadmin' || env.S3_SECRET_KEY === 'minioadmin') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_ACCESS_KEY'],
        message: 'Must not use default minioadmin credentials in production',
      });
    }

    if (!env.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in production',
      });
    }
  });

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
