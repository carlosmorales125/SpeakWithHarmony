import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { deleteEverything } from '../../src/main/services/delete-everything';

it('leaves nothing Harmony wrote, not even leftovers, and touches nothing else', () => {
  const folder = mkdtempSync(join(tmpdir(), 'harmony-delete-'));
  try {
    const own = [
      ...['harmony.db', 'harmony.db-wal', 'harmony.db-journal', 'harmony.db.before-encryption'],
      ...['harmony.db.before-encryption.tmp', 'secrets.bin', 'secrets.bin.new', 'window.json'],
    ];
    for (const name of [...own, 'Preferences']) writeFileSync(join(folder, name), 'x');
    mkdirSync(join(folder, 'voice-models', 'speech'), { recursive: true });
    writeFileSync(join(folder, 'voice-models', 'speech', 'model.onnx'), 'x');
    expect(deleteEverything(folder)).toEqual([]);
    expect(readdirSync(folder)).toEqual(['Preferences']);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
