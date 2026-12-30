import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openStorage } from '../../src/main/storage';

const migrationsFolder = join(import.meta.dirname, '../../src/main/db/migrations');
const key = 'ab'.repeat(32);
let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'harmony storage '));
  file = join(dir, 'harmony.db');
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('openStorage', () => {
  it('is encrypted with a key, and says when it is not', () => {
    const plain = openStorage({ file, migrationsFolder, key: { state: 'none' } });
    expect(plain).toMatchObject({ state: 'ok', encrypted: false });
    plain.database?.close();
    const encrypted = openStorage({ file, migrationsFolder, key: { state: 'key', key } });
    expect(encrypted).toMatchObject({ state: 'ok', encrypted: true });
    encrypted.database?.close();
  });

  it.each(['locked', 'missing'] as const)('touches nothing when the key is %s', (state) => {
    const storage = openStorage({ file, migrationsFolder, key: { state } });
    expect(storage).toEqual({ database: null, state: 'locked', encrypted: false });
    expect(existsSync(file)).toBe(false);
  });

  it('leaves a file it cannot open as it was, and logs none of it', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    writeFileSync(file, 'private words '.repeat(400));
    const before = readFileSync(file);
    const storage = openStorage({ file, migrationsFolder, key: { state: 'key', key } });
    expect(storage).toEqual({ database: null, state: 'error', encrypted: false });
    expect(readFileSync(file)).toEqual(before);
    expect(JSON.stringify(log.mock.calls)).not.toContain('private words');
  });

  it('deletes the turns of a deleted lesson', () => {
    const { database } = openStorage({ file, migrationsFolder, key: { state: 'none' } });
    const { client } = database!;
    client.exec(`insert into lessons values ('a', 'en', 'es', 1, 1, 0);
      insert into turns (lesson_id, learner_text, created_at) values ('a', 'Hola', 1);
      delete from lessons;`);
    expect(client.prepare('select count(*) as n from turns').get()).toEqual({ n: 0 });
    database!.close();
  });
});
