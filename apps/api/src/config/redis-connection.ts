export interface BullRedisConnectionOptions {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db?: number;
  tls?: Record<string, never>;
  maxRetriesPerRequest: null;
}

export function parseRedisConnection(redisUrl: string): BullRedisConnectionOptions {
  const parsed = new URL(redisUrl);
  const rawDb = parsed.pathname.replace(/^\//, '');
  const parsedDb = rawDb.length > 0 ? Number(rawDb) : undefined;

  return {
    host: parsed.hostname || 'localhost',
    port: parsed.port ? Number(parsed.port) : 6379,
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    ...(parsedDb !== undefined && Number.isInteger(parsedDb) && parsedDb >= 0
      ? { db: parsedDb }
      : {}),
    ...(parsed.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}
