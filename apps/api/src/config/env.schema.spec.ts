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

  it('defaults SMTP_SECURE to false and parses optional SMTP auth credentials', () => {
    const devEnv = validateEnv({ NODE_ENV: 'development' });
    expect(devEnv.SMTP_SECURE).toBe(false);
    expect(devEnv.SMTP_USER).toBeUndefined();
    expect(devEnv.SMTP_PASS).toBeUndefined();

    const customEnv = validateEnv({
      NODE_ENV: 'development',
      SMTP_SECURE: 'true',
      SMTP_USER: 'apikey',
      SMTP_PASS: 'secret',
    });
    expect(customEnv.SMTP_SECURE).toBe(true);
    expect(customEnv.SMTP_USER).toBe('apikey');
    expect(customEnv.SMTP_PASS).toBe('secret');
  });

  it('requires COOKIE_SECURE=true when COOKIE_SAME_SITE is none', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE must be true when COOKIE_SAME_SITE is none/);

    const valid = validateEnv({
      NODE_ENV: 'development',
      COOKIE_SAME_SITE: 'none',
      COOKIE_SECURE: 'true',
    });
    expect(valid.COOKIE_SAME_SITE).toBe('none');
    expect(valid.COOKIE_SECURE).toBe(true);
  });

  it('allows DEMO_MODE in production only when ALLOW_SHOWCASE_DEMO=true is explicitly set', () => {
    const showcaseEnv = validateEnv({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'prod-access-secret-very-secure-123456',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-very-secure-123456',
      S3_ACCESS_KEY: 'prod-s3-key',
      S3_SECRET_KEY: 'prod-s3-secret',
      COOKIE_SECURE: 'true',
      DEMO_MODE: 'true',
      ALLOW_SHOWCASE_DEMO: 'true',
    });

    expect(showcaseEnv.DEMO_MODE).toBe(true);
    expect(showcaseEnv.ALLOW_SHOWCASE_DEMO).toBe(true);
  });

  it('rejects .env.example placeholder secrets and matching JWT secrets in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'change-me-access-secret-min-32-chars',
        JWT_REFRESH_SECRET: 'prod-refresh-secret-very-secure-123456',
        S3_ACCESS_KEY: 'prod-s3-key',
        S3_SECRET_KEY: 'prod-s3-secret',
        COOKIE_SECURE: 'true',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'prod-access-secret-very-secure-123456',
        JWT_REFRESH_SECRET: 'DEV-custom-refresh-secret-min-32-chars',
        S3_ACCESS_KEY: 'prod-s3-key',
        S3_SECRET_KEY: 'prod-s3-secret',
        COOKIE_SECURE: 'true',
      }),
    ).toThrow(/JWT_REFRESH_SECRET/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'prod-identical-secret-very-secure-1234',
        JWT_REFRESH_SECRET: 'prod-identical-secret-very-secure-1234',
        S3_ACCESS_KEY: 'prod-s3-key',
        S3_SECRET_KEY: 'prod-s3-secret',
        COOKIE_SECURE: 'true',
      }),
    ).toThrow(/JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET in production/);
  });
});
