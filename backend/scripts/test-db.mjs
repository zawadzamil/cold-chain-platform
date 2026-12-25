// Starts or stops a throwaway Postgres for the integration tests. It never touches an installed server.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (process.env.TEST_DB_HOST) process.exit(0); // CI brings its own Postgres.

const bin = process.env.PG_BIN ?? 'C:/Program Files/PostgreSQL/18/bin';
const data = resolve(import.meta.dirname, '../../.pgtest');
const run = (tool, args) => execFileSync(join(bin, tool), args, { stdio: 'ignore' });
const isRunning = () => {
  try {
    run('pg_ctl', ['-D', data, 'status']);
    return true;
  } catch {
    return false;
  }
};

if (process.argv[2] === 'stop') {
  if (isRunning()) run('pg_ctl', ['-D', data, '-m', 'fast', 'stop']);
} else {
  if (!existsSync(join(data, 'PG_VERSION'))) run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-locale']);
  if (!isRunning()) run('pg_ctl', ['-D', data, '-l', join(data, 'server.log'), '-o', '-p 5544 -c listen_addresses=127.0.0.1 -c max_connections=200', '-w', 'start']);
  console.log('Test Postgres is ready on 127.0.0.1:5544');
}
