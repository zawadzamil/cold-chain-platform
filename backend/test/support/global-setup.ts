import './test-env';
import { Client } from 'pg';

/** Gives each Jest worker its own empty database, so suites can run in parallel. */
export default async function globalSetup({ maxWorkers }: { maxWorkers: number }) {
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: 'postgres',
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });
  await client.connect();
  for (let worker = 1; worker <= maxWorkers; worker++) {
    await client.query(`DROP DATABASE IF EXISTS coldchain_test_${worker} WITH (FORCE)`);
    await client.query(`CREATE DATABASE coldchain_test_${worker}`);
  }
  await client.end();
}
