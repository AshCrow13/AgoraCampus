import { parseRedisConnection } from './redis-connection';

describe('parseRedisConnection', () => {
  it('parses standard redis:// URL without TLS', () => {
    const conn = parseRedisConnection('redis://localhost:6379');

    expect(conn).toEqual({
      host: 'localhost',
      port: 6379,
      maxRetriesPerRequest: null,
    });
    expect(conn.tls).toBeUndefined();
  });

  it('parses rediss:// URL with TLS, decoded credentials, and db index', () => {
    const conn = parseRedisConnection('rediss://user%40org:p%40ssword@redis.upstash.io:6380/2');

    expect(conn).toEqual({
      host: 'redis.upstash.io',
      port: 6380,
      username: 'user@org',
      password: 'p@ssword',
      db: 2,
      tls: {},
      maxRetriesPerRequest: null,
    });
  });
});
