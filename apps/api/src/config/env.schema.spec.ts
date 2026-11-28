import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  it('provides safe defaults in development and enables swagger', () => {
    const env = validateEnv({ NODE_ENV: 'development' });

    expect(env.DEMO_MODE).toBe(true);
    expect(env.SWAGGER_ENABLED).toBe(true);
  });

  it('rejects default secrets and insecure cookies in production', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('accepts valid production configuration and forces DEMO_MODE=false', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'prod-access-secret-very-secure-123456',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-very-secure-123456',
      S3_ACCESS_KEY: 'prod-s3-key',
      S3_SECRET_KEY: 'prod-s3-secret',
      COOKIE_SECURE: 'true',
      DEMO_MODE: 'true',
    });

    expect(env.DEMO_MODE).toBe(false);
    expect(env.SWAGGER_ENABLED).toBe(false);
    expect(env.COOKIE_SECURE).toBe(true);
  });
});
