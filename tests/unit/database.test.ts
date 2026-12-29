import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import Plain from 'better-sqlite3';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type HarmonyDatabase } from '../../src/main/db';
import { looksEncrypted } from '../../src/main/db/encryption';
import { SettingsService } from '../../src/main/services/settings-service';
import { DEFAULT_SETTINGS } from '@shared/settings';

const migrationsFolder = join(import.meta.dirname, '../../src/main/db/migrations');
let dir: string;
let open: HarmonyDatabase[];

function connect(file = 'harmony.db'): HarmonyDatabase {
  const database = openDatabase({ file: join(dir, file), migrationsFolder });
  open.push(database);
  return database;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'harmony db with spaces '));
  open = [];
});
afterEach(() => {
  for (const database of open) database.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('openDatabase', () => {
  it('creates the settings table and turns on WAL', () => {
    const { client } = connect();
    expect(client.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(client.pragma('busy_timeout', { simple: true })).toBe(5000);
    expect(client.prepare('select count(*) as n from settings').get()).toEqual({ n: 0 });
  });

  it('can be opened again after migrating', () => {
    connect().close();
    expect(() => connect()).not.toThrow();
  });

  it('throws when the file is not a database', () => {
    writeFileSync(join(dir, 'broken.db'), 'this is not a database, not even close '.repeat(40));
    expect(() => connect('broken.db')).toThrow();
  });
});

describe('SettingsService', () => {
  it('returns the defaults at first', () => {
    expect(new SettingsService(connect()).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps changes after the app restarts', () => {
    const first = connect();
    new SettingsService(first).update({ learning_language: 'ja' });
    first.close();
    expect(new SettingsService(connect()).get()).toEqual({
      ...DEFAULT_SETTINGS,
      learning_language: 'ja',
    });
  });

  it('ignores damaged and unknown rows', () => {
    const database = connect();
    const insert = database.client.prepare('insert into settings (key, value_json) values (?, ?)');
    insert.run('learning_language', '"tlh"');
    insert.run('from_a_newer_version', '1');
    expect(new SettingsService(database).get()).toEqual(DEFAULT_SETTINGS);
    database.client.exec("update settings set value_json = 'not json'");
    expect(new SettingsService(database).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('tells listeners about a change', () => {
    const service = new SettingsService(connect());
    const listener = vi.fn();
    service.onChange(listener);
    service.update({ learning_language: 'ko' });
    expect(listener).toHaveBeenCalledExactlyOnceWith({
      ...DEFAULT_SETTINGS,
      learning_language: 'ko',
    });
  });

  it('works in memory when there is no database', () => {
    const service = new SettingsService(null);
    service.update({ learning_language: 'it' });
    expect(service.get().learning_language).toBe('it');
  });
});

describe('openDatabase with a key', () => {
  const KEY = 'ab'.repeat(32);
  const OTHER = 'cd'.repeat(32);
  const file = () => join(dir, 'harmony.db');
  const withKey = (key: string | null = KEY) => {
    const database = openDatabase({ file: file(), migrationsFolder, key });
    open.push(database);
    return database;
  };
  const save = (database: HarmonyDatabase) =>
    new SettingsService(database, {}).update({ learning_language: 'et' });
  const readsLanguage = (database: HarmonyDatabase) =>
    new SettingsService(database, {}).get().learning_language;
  const unreadable = () => {
    const plain = new Plain(file());
    try {
      return (() => {
        try {
          plain.prepare('select count(*) from sqlite_master').get();
          return false;
        } catch {
          return true;
        }
      })();
    } finally {
      plain.close();
    }
  };

  it("can't be read without the key", () => {
    const database = withKey();
    save(database);
    database.close();
    expect(unreadable()).toBe(true);
    expect(readFileSync(file()).includes('"et"')).toBe(false);
    expect(readsLanguage(withKey())).toBe('et');
  });

  it('encrypts a database that was not encrypted, keeping what it holds', () => {
    const before = withKey(null);
    save(before);
    before.close();
    const after = withKey();
    expect(readsLanguage(after)).toBe('et');
    expect(after.client.pragma('journal_mode', { simple: true })).toBe('wal');
    after.close();
    expect(unreadable()).toBe(true);
    expect(existsSync(`${file()}.before-encryption`)).toBe(false);
  });

  it('starts again from the copy when Harmony stopped while encrypting', () => {
    const before = withKey(null);
    save(before);
    before.client.pragma('journal_mode = DELETE');
    before.close();
    copyFileSync(file(), `${file()}.before-encryption`);
    // Half written.
    writeFileSync(file(), readFileSync(file()).subarray(0, 1000));
    expect(readsLanguage(withKey())).toBe('et');
    expect(existsSync(`${file()}.before-encryption`)).toBe(false);
  });

  it('keeps the database when Harmony stopped while making the copy', () => {
    const before = withKey(null);
    save(before);
    before.client.pragma('journal_mode = DELETE');
    before.close();
    const bytes = readFileSync(file());
    // The copy is half written: it must never replace the database.
    writeFileSync(`${file()}.before-encryption.tmp`, bytes.subarray(0, 1000));
    writeFileSync(`${file()}.before-encryption`, bytes.subarray(0, 1000));
    expect(readsLanguage(withKey())).toBe('et');
    expect(existsSync(`${file()}.before-encryption`)).toBe(false);
    expect(existsSync(`${file()}.before-encryption.tmp`)).toBe(false);
  });

  it('refuses another key, and leaves the file as it was', () => {
    withKey().close();
    const bytes = readFileSync(file());
    expect(() => withKey(OTHER)).toThrow();
    expect(() => withKey(null)).toThrow();
    expect(readFileSync(file())).toEqual(bytes);
  });
});

describe('looksEncrypted', () => {
  it('tells files only a key can open from plain, empty or missing ones', () => {
    const file = join(dir, 'x.db');
    expect(looksEncrypted(file)).toBe(false);
    writeFileSync(file, '');
    expect(looksEncrypted(file)).toBe(false);
    openDatabase({ file, migrationsFolder }).close();
    expect(looksEncrypted(file)).toBe(false);
    rmSync(file);
    openDatabase({ file, migrationsFolder, key: 'ab'.repeat(32) }).close();
    expect(looksEncrypted(file)).toBe(true);
  });
});
