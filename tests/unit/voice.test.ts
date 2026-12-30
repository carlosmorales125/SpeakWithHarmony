import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings';
import { mayUse, microphoneAllowed } from '../../src/main/voice/microphone-access';
import { Voice } from '../../src/main/voice/voice';

function setUp(patch: Partial<Settings> = {}, { ready = true, allowed = true } = {}) {
  const sound = { samples: new Float32Array(4), sampleRate: 44_100 };
  const worker = {
    speak: vi.fn(() => Promise.resolve(sound)),
    listen: vi.fn(() => Promise.resolve()),
    stopListening: vi.fn(() => Promise.resolve()),
    unload: vi.fn(() => Promise.resolve()),
  };
  const downloads = { isReady: () => ready, remove: vi.fn(() => Promise.resolve()) };
  const settings = {
    ...DEFAULT_SETTINGS,
    ...{ known_language: 'en' as const, learning_language: 'es' as const },
    ...patch,
  };
  const voice = new Voice({
    ...{ folder: '/models', downloads, worker },
    settings: () => settings,
    microphoneAllowed: () => Promise.resolve(allowed),
  });
  return { voice, worker, downloads, sound };
}

describe('Voice', () => {
  it('speaks with the chosen voice and pace', async () => {
    const { voice, worker, sound } = setUp({ speaker: 3, speak_slowly: true });
    expect(await voice.speak({ text: 'Hola', lang: 'es' })).toEqual(sound);
    expect(worker.speak).toHaveBeenCalledWith({
      ...{ text: 'Hola', lang: 'es', speaker: 3, slow: true, folder: '/models' },
    });
  });

  it.each([
    ['muted', { voice_on: false }, {}],
    ['not downloaded', {}, { ready: false }],
  ])('makes no sound when %s', async (_name, patch, state) => {
    const { voice, worker } = setUp(patch, state);
    expect(await voice.speak({ text: 'Hola', lang: 'es' })).toBeNull();
    expect(worker.speak).not.toHaveBeenCalled();
  });

  it('shows the text without sound when her voice fails', async () => {
    const { voice, worker } = setUp();
    worker.speak.mockRejectedValueOnce(new Error('broken'));
    expect(await voice.speak({ text: 'Hola', lang: 'es' })).toBeNull();
  });

  it('says hello in the language being learned, even when muted', async () => {
    const { voice, worker } = setUp({ voice_on: false });
    await voice.hello(2);
    expect(worker.speak).toHaveBeenCalledWith(expect.objectContaining({ lang: 'es', speaker: 2 }));
  });

  it('listens for both languages', async () => {
    const { voice, worker } = setUp();
    expect(await voice.listen()).toBe('ok');
    expect(worker.listen).toHaveBeenCalledWith({ folder: '/models', languages: ['en', 'es'] });
  });

  it('says why it cannot listen', async () => {
    expect(await setUp({}, { ready: false }).voice.listen()).toBe('missing');
    expect(await setUp({}, { allowed: false }).voice.listen()).toBe('denied');
    const { voice, worker } = setUp();
    worker.listen.mockRejectedValueOnce(new Error('broken'));
    expect(await voice.listen()).toBe('failed');
  });

  it('closes the files before deleting them', async () => {
    const { voice, worker, downloads } = setUp();
    await voice.remove('hearing');
    expect(worker.unload.mock.invocationCallOrder[0]).toBeLessThan(
      downloads.remove.mock.invocationCallOrder[0]!,
    );
  });
});

describe('microphone access', () => {
  const request = {
    ...{ url: 'app://harmony/index.html', isMainFrame: true, permission: 'media' },
    mediaTypes: ['audio'],
  };
  it('gives only the microphone, only to her own page', () => {
    expect(mayUse(request)).toBe(true);
    expect(mayUse({ ...request, mediaTypes: ['video'] })).toBe(false);
    expect(mayUse({ ...request, mediaTypes: ['audio', 'video'] })).toBe(false);
    expect(mayUse({ ...request, mediaTypes: undefined })).toBe(false);
    expect(mayUse({ ...request, permission: 'geolocation' })).toBe(false);
    expect(mayUse({ ...request, isMainFrame: false })).toBe(false);
    expect(mayUse({ ...request, url: 'https://example.com' })).toBe(false);
  });

  it('asks on macOS only when the person was never asked', async () => {
    const ask = vi.fn(() => Promise.resolve(true));
    const system = (status: string) => ({
      getMediaAccessStatus: () => status,
      askForMediaAccess: ask,
    });
    expect(await microphoneAllowed(system('denied'), 'darwin')).toBe(false);
    expect(await microphoneAllowed(system('granted'), 'darwin')).toBe(true);
    expect(await microphoneAllowed(system('denied'), 'linux')).toBe(true);
    expect(ask).not.toHaveBeenCalled();
    expect(await microphoneAllowed(system('not-determined'), 'darwin')).toBe(true);
    expect(ask).toHaveBeenCalledOnce();
  });
});
