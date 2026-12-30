import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Everything Harmony wrote, by how the names start: a database or key file can leave others beside
 * it, such as an unencrypted copy when encrypting it was interrupted. Chromium's own files in the
 * folder hold nothing about lessons.
 */
const OWN = ['harmony.db', 'secrets.bin', 'voice-models', 'window.json', '.updaterId'];

/** Deletes them once nothing has them open. Returns what could not be deleted. */
export function deleteEverything(userData: string): string[] {
  const left: string[] = [];
  for (const name of readdirSync(userData)) {
    if (!OWN.some((start) => name.startsWith(start))) continue;
    const path = join(userData, name);
    try {
      rmSync(path, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      left.push(path);
    }
  }
  return left;
}
