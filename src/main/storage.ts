import type { AppStatus } from '@shared/ipc-contract';
import { openDatabase, type HarmonyDatabase } from './db';
import type { DatabaseKey } from './services/secrets-service';

export interface Storage {
  database: HarmonyDatabase | null;
  state: AppStatus['storage'];
  encrypted: boolean;
}

/**
 * Opens the saved data. If that fails, the app still works, but keeps everything in memory only,
 * and the file stays as it is.
 */
export function openStorage(options: {
  file: string;
  migrationsFolder: string;
  key: DatabaseKey;
}): Storage {
  const { key, ...files } = options;
  if (key.state === 'locked' || key.state === 'missing') {
    return { database: null, state: 'locked', encrypted: false };
  }
  try {
    const database = openDatabase({ ...files, key: key.state === 'key' ? key.key : null });
    return { database, state: 'ok', encrypted: key.state === 'key' };
  } catch (error) {
    // Only the code goes to the log: a message could quote saved text.
    const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
    console.error(`Could not open the database (${code})`);
    return { database: null, state: 'error', encrypted: false };
  }
}
