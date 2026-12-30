import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceFile, VoiceStatus } from '@shared/voice';
import { VOICE_MODELS } from '@shared/voice';
import { VoiceDownloads } from '../../src/main/voice/downloads';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'harmony voice '));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const content = 'the sound of her voice';
const file = (path: string, text = content): VoiceFile => ({
  path,
  sha256: createHash('sha256').update(text).digest('hex'),
  bytes: text.length,
  url: `https://models.test/${path}`,
});
const models = {
  'tts-supertonic-3': [file('a.onnx'), file('b.bin')],
  'stt-whisper-small': [file('c.onnx')],
  'vad-silero': [file('d.onnx')],
};

function setUp(
  answer: (url: string, init: RequestInit) => Response | Promise<Response> = () =>
    new Response(content),
  free = 1e12,
) {
  const changes: VoiceStatus[] = [];
  const fetch = vi.fn((url: string, init: RequestInit) => Promise.resolve(answer(url, init)));
  const downloads = new VoiceDownloads({
    ...{ folder, fetch, models },
    onChange: (status) => changes.push(status),
    freeSpace: () => Promise.resolve(free),
  });
  const settled = () =>
    vi.waitFor(() => expect(downloads.status().speaking.state).not.toBe('downloading'));
  return { downloads, fetch, changes, settled };
}
const path = (name: string) => join(folder, 'tts-supertonic-3', name);

describe('VoiceDownloads', () => {
  it('asks for nothing until the person does, then fetches one part', async () => {
    const { downloads, fetch, changes, settled } = setUp();
    expect(fetch).not.toHaveBeenCalled();
    expect(downloads.status().speaking).toEqual({
      ...{ state: 'missing', bytes: content.length * 2, received: 0, problem: null },
    });
    downloads.download('speaking');
    downloads.download('speaking');
    await settled();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://models.test/a.onnx',
      'https://models.test/b.bin',
    ]);
    expect(downloads.isReady('speaking')).toBe(true);
    expect(downloads.isReady('hearing')).toBe(false);
    expect(readFileSync(path('a.onnx'), 'utf8')).toBe(content);
    expect(changes.at(-1)?.speaking.state).toBe('ready');
  });

  it('deletes a file that is not the expected one', async () => {
    const { downloads, settled } = setUp(() => new Response('the sound of his voice'));
    downloads.download('speaking');
    await settled();
    expect(downloads.status().speaking).toMatchObject({ state: 'missing', problem: 'damaged' });
    expect(existsSync(path('a.onnx'))).toBe(false);
    expect(existsSync(path('a.onnx.part'))).toBe(false);
  });

  it('goes on where an interrupted download stopped', async () => {
    mkdirSync(join(folder, 'tts-supertonic-3'));
    writeFileSync(path('a.onnx.part'), content.slice(0, 9));
    const { downloads, fetch, settled } = setUp((_url, { headers }) => {
      const range = (headers as Record<string, string>).range;
      return range ? new Response(content.slice(9), { status: 206 }) : new Response(content);
    });
    expect(downloads.status().speaking.received).toBe(9);
    downloads.download('speaking');
    await settled();
    expect(fetch.mock.calls[0]?.[1].headers).toEqual({ range: 'bytes=9-' });
    expect(readFileSync(path('a.onnx'), 'utf8')).toBe(content);
  });

  it('starts over when the server ignores the range', async () => {
    mkdirSync(join(folder, 'tts-supertonic-3'));
    writeFileSync(path('a.onnx.part'), content.slice(0, 9));
    const { downloads, settled } = setUp();
    downloads.download('speaking');
    await settled();
    expect(downloads.isReady('speaking')).toBe(true);
  });

  it('keeps what came when the connection ends early', async () => {
    const { downloads, settled } = setUp(() => new Response(content.slice(0, 5)));
    downloads.download('speaking');
    await settled();
    expect(downloads.status().speaking).toMatchObject({ problem: 'failed', received: 5 });
  });

  it('stops when asked, without calling it a problem', async () => {
    const { downloads } = setUp(
      (_url, { signal }) =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(content.slice(0, 5)));
              signal!.addEventListener('abort', () => controller.error(signal!.reason));
            },
          }),
        ),
    );
    downloads.download('speaking');
    await vi.waitFor(() => expect(downloads.status().speaking.received).toBe(5));
    await downloads.stop('speaking');
    expect(downloads.status().speaking).toMatchObject({
      ...{ state: 'missing', received: 5, problem: null },
    });
  });

  it('does not start without enough space', async () => {
    const { downloads, fetch, settled } = setUp(undefined, 10);
    downloads.download('speaking');
    await settled();
    expect(downloads.status().speaking.problem).toBe('no_space');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('removes one part and leaves the other', async () => {
    const { downloads, settled } = setUp();
    downloads.download('speaking');
    downloads.download('hearing');
    await settled();
    await vi.waitFor(() => expect(downloads.isReady('hearing')).toBe(true));
    await downloads.remove('speaking');
    expect(downloads.status().speaking).toMatchObject({ state: 'missing', received: 0 });
    expect(downloads.isReady('hearing')).toBe(true);
  });
});

it('pins every model to one commit or release', () => {
  for (const { url, sha256 } of Object.values(VOICE_MODELS).flat()) {
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(url).toMatch(
      /^https:\/\/(huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/|github\.com\/k2-fsa\/)/,
    );
  }
});
