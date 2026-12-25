import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SPECS, TABLES } from '@/data/schema';

const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const COMMON = ['user_id', 'id', 'created_at', 'updated_at', 'synced_at', 'deleted'];

it.each(TABLES)('%s has the same columns in the app and in schema.sql', (table) => {
  const body = new RegExp(`create table if not exists public\\.${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql)?.[1];
  expect(body).toBeDefined();
  const columns = [
    ...body!.matchAll(/^ {2}([a-z_]+) +(?:uuid|text|date|timestamptz|boolean|jsonb|smallint|integer|numeric)/gm),
  ];
  expect(columns.map((match) => match[1]).sort()).toEqual([...COMMON, ...Object.keys(SPECS[table])].sort());
});

it('has the number of tables announced in the guide', () => {
  const guide = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  expect(guide).toContain(`il y a ${sql.match(/^create table if not exists/gm)!.length} tables`);
});

it('protects every table', () => {
  const list = /foreach t in array array\[([\s\S]*?)\]/.exec(sql)![1]!;
  expect([...list.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]).sort()).toEqual([...TABLES].sort());
});
