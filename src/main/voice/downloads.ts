import { createHash, type Hash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { mkdir, open, rename, rm, statfs } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  PART_MODELS,
  VOICE_MODELS,
  VOICE_PARTS,
  type PartStatus,
  type VoiceFile,
  type VoiceModelId,
  type VoicePart,
  type VoiceStatus,
} from '@shared/voice';

interface Options {
  /** Each model is in its own folder here. */
  folder: string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  onChange: (status: VoiceStatus) => void;
  models?: Record<VoiceModelId, VoiceFile[]>;
  freeSpace?: (folder: string) => Promise<number>;
}

/** A file that isn't the one Harmony expects. */
class Damaged extends Error {}
class NoSpace extends Error {}

/** Progress at most four times a second. */
const PROGRESS_EVERY_MS = 250;

const sizeOf = (path: string) => statSync(path, { throwIfNoEntry: false })?.size ?? 0;

async function freeSpace(folder: string): Promise<number> {
  const { bavail, bsize } = await statfs(folder);
  return bavail * bsize;
}

async function hashFile(path: string): Promise<Hash> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash;
}

/**
 * Downloads Harmony's voice and hearing when the person asks, never by itself. An interrupted
 * download goes on where it stopped. A file is used only after its SHA-256 matched.
 */
export class VoiceDownloads {
  private readonly models: Record<VoiceModelId, VoiceFile[]>;
  private readonly running = new Map<VoicePart, { abort: AbortController; done: Promise<void> }>();
  private readonly problems = new Map<VoicePart, PartStatus['problem']>();
  private lastProgress = 0;

  constructor(private readonly options: Options) {
    this.models = options.models ?? VOICE_MODELS;
  }

  status(): VoiceStatus {
    const [speaking, hearing] = VOICE_PARTS.map((part) => this.statusOf(part));
    return { speaking: speaking!, hearing: hearing! };
  }

  isReady(part: VoicePart): boolean {
    return this.statusOf(part).state === 'ready';
  }

  /** Starts or continues. Progress comes through `onChange`. */
  download(part: VoicePart): void {
    if (this.running.has(part) || this.isReady(part)) return;
    this.problems.delete(part);
    const abort = new AbortController();
    const done = this.fetchPart(part, abort.signal)
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        const full = error instanceof NoSpace || (error as { code?: unknown }).code === 'ENOSPC';
        this.problems.set(
          part,
          full ? 'no_space' : error instanceof Damaged ? 'damaged' : 'failed',
        );
      })
      .finally(() => {
        this.running.delete(part);
        this.changed();
      });
    this.running.set(part, { abort, done });
    this.changed();
  }

  /** What came so far is kept. */
  async stop(part: VoicePart): Promise<void> {
    const download = this.running.get(part);
    download?.abort.abort();
    await download?.done;
  }

  async stopAll(): Promise<void> {
    await Promise.all(VOICE_PARTS.map((part) => this.stop(part)));
  }

  async remove(part: VoicePart): Promise<void> {
    await this.stop(part);
    this.problems.delete(part);
    try {
      for (const model of PART_MODELS[part]) {
        const folder = join(this.options.folder, model);
        await rm(folder, { recursive: true, force: true, maxRetries: 3 });
      }
    } finally {
      this.changed();
    }
  }

  private files(part: VoicePart) {
    return PART_MODELS[part].flatMap((model) =>
      this.models[model].map((file) => ({
        ...file,
        target: join(this.options.folder, model, file.path),
      })),
    );
  }

  private statusOf(part: VoicePart): PartStatus {
    let bytes = 0;
    let received = 0;
    let whole = true;
    for (const { bytes: size, target } of this.files(part)) {
      bytes += size;
      if (sizeOf(target) === size) received += size;
      else {
        whole = false;
        received += Math.min(size, sizeOf(`${target}.part`));
      }
    }
    const state = this.running.has(part) ? 'downloading' : whole ? 'ready' : 'missing';
    return { state, bytes, received, problem: this.problems.get(part) ?? null };
  }

  private async fetchPart(part: VoicePart, signal: AbortSignal): Promise<void> {
    const { bytes, received } = this.statusOf(part);
    await mkdir(this.options.folder, { recursive: true });
    const free = await (this.options.freeSpace ?? freeSpace)(this.options.folder);
    if (free < bytes - received) throw new NoSpace();
    for (const file of this.files(part)) {
      if (sizeOf(file.target) !== file.bytes) await this.fetchFile(file, signal);
    }
  }

  private async fetchFile(file: VoiceFile & { target: string }, signal: AbortSignal) {
    const part = `${file.target}.part`;
    await mkdir(dirname(part), { recursive: true });
    let start = sizeOf(part);
    if (start > file.bytes) start = 0;
    let hash = start > 0 ? await hashFile(part) : createHash('sha256');
    if (start < file.bytes) {
      const response = await this.options.fetch(file.url, {
        headers: start > 0 ? { range: `bytes=${start}-` } : {},
        signal,
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      if (start > 0 && response.status !== 206) {
        // The server sends the whole file again.
        start = 0;
        hash = createHash('sha256');
      }
      let size = start;
      const handle = await open(part, start > 0 ? 'a' : 'w');
      try {
        for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
          signal.throwIfAborted();
          size += chunk.byteLength;
          if (size > file.bytes) break;
          await handle.write(chunk);
          hash.update(chunk);
          this.progress();
        }
      } finally {
        await handle.close();
      }
      signal.throwIfAborted();
      // A connection that ended early goes on from here next time.
      if (size < file.bytes) throw new Error('The download ended early');
      if (size > file.bytes) return this.reject(part);
    }
    if (hash.digest('hex') !== file.sha256) return this.reject(part);
    await rename(part, file.target);
  }

  private async reject(part: string): Promise<never> {
    await rm(part, { force: true });
    throw new Damaged();
  }

  private progress(): void {
    const now = Date.now();
    if (now - this.lastProgress < PROGRESS_EVERY_MS) return;
    this.lastProgress = now;
    this.changed();
  }

  private changed(): void {
    this.options.onChange(this.status());
  }
}
