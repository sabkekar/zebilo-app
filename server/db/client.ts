import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { getPostgresConnectionConfig, isPostgresConfigured } from '../core/config.ts';

let poolInstance: Pool | null = null;

export function getPool(): Pool {
  if (!isPostgresConfigured()) {
    throw new Error('PostgreSQL connection environment variables are not configured.');
  }
  if (!poolInstance) {
    poolInstance = new Pool(getPostgresConnectionConfig());
    poolInstance.on('error', (err) => {
      console.error('[pg-pool] Unexpected idle client error:', err.message);
    });
  }
  return poolInstance;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function pingPostgres(): Promise<{
  ok: boolean;
  latencyMs?: number;
  version?: string;
  error?: string;
}> {
  if (!isPostgresConfigured()) {
    return { ok: false, error: 'not_configured' };
  }
  const start = Date.now();
  try {
    const res = await query<{ version: string }>('SELECT version() AS version');
    const versionRaw = res.rows[0]?.version || '';
    const versionShort = versionRaw.split(',')[0]?.trim() || 'PostgreSQL';
    return { ok: true, latencyMs: Date.now() - start, version: versionShort };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'connection_failed',
    };
  }
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    const closing = poolInstance;
    poolInstance = null;
    await closing.end();
  }
}
