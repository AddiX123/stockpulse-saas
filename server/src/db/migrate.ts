import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from './pool.js';

const migrationsDir = path.resolve(import.meta.dirname, '../../db/migrations');

async function main() {
  await pool.query(`
    create table if not exists schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const applied = await pool.query<{ version: string }>('select version from schema_migrations');
  const done = new Set(applied.rows.map((r) => r.version));
  let count = 0;

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    console.log(`applying ${file}`);
    await pool.query('begin');
    try {
      await pool.query(sql);
      await pool.query('insert into schema_migrations (version) values ($1)', [file]);
      await pool.query('commit');
      count += 1;
    } catch (err) {
      await pool.query('rollback');
      throw err;
    }
  }

  console.log(`migrations complete: ${count} applied, ${files.length - count} already applied`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
