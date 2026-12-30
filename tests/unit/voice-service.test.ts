import { describe, expect, it, vi } from 'vitest';
import { realWords, speakable, VoiceService } from '../../src/worker/voice/voice-service';

const folder = '/models';
const loud = new Float32Array(1_600).fill(0.5);
const quiet = new Float32Array(1_600);

function setUp(transcribe = () => Promise.resolve('Hola, me llamo Ana.')) {
  const segments: Float32Array[] = [];
  let speaking = false;
  const activity = {
    accept: vi.fn((samples: Float32Array) => {
      if (speaking && samples[0] === 0) segments.push(new Float32Array(16_000));
      speaking = samples[0] !== 0;
    }),
    segments: () => segments.splice(0),
    speaking: () => speaking,
    reset: vi.fn(() => {
      speaking = false;
      segments.length = 0;
    }),
  };
  const sound = { samples: new Float32Array(10), sampleRate: 44_100 };
  const engines = {
    speech: vi.fn(() => Promise.resolve({ speak: vi.fn(() => Promise.resolve(sound)) })),
    hearing: vi.fn(() => Promise.resolve({ transcribe: vi.fn(transcribe) })),
    activity: vi.fn(() => activity),
  };
  const emit = vi.fn();
  return { service: new VoiceService(engines, emit), engines, emit, sound };
}
const line = { text: 'Hola', lang: 'es', speaker: 0, slow: false, folder } as const;

describe('VoiceService', () => {
  it('loads her voice once, on first use', async () => {
    const { service, engines, sound } = setUp();
    expect(engines.speech).not.toHaveBeenCalled();
    expect(await service.speak(line)).toEqual(sound);
    await service.speak(line);
    expect(engines.speech).toHaveBeenCalledTimes(1);
  });

  it('tries again after her voice could not be loaded', async () => {
    const { service, engines, sound } = setUp();
    engines.speech.mockRejectedValueOnce(new Error('broken'));
    await expect(service.speak(line)).rejects.toThrow('broken');
    expect(await service.speak(line)).toEqual(sound);
  });

  it('has no sound for a line of emoji', async () => {
    const { service, engines } = setUp();
    expect(await service.speak({ ...line, text: '🎉' })).toBeNull();
    expect(engines.speech).not.toHaveBeenCalled();
  });

  it('says when someone speaks, and what they said', async () => {
    const { service, emit } = setUp();
    await service.listen({ folder, languages: ['en', 'es'] });
    expect(service.frames(loud)).toBe(true);
    service.frames(quiet);
    await service.idle();
    expect(emit.mock.calls).toEqual([
      ['voice:activity', { speaking: true }],
      ['voice:activity', { speaking: false }],
      ['voice:heard', { text: 'Hola, me llamo Ana.' }],
    ]);
  });

  it('hears nothing before it listens, or after it stops', async () => {
    const { service, emit } = setUp();
    expect(service.frames(loud)).toBe(false);
    await service.listen({ folder, languages: ['en', 'es'] });
    service.frames(loud);
    service.frames(quiet);
    service.stopListening();
    await service.idle();
    expect(emit).not.toHaveBeenCalledWith('voice:heard', expect.anything());
    expect(service.frames(loud)).toBe(false);
  });

  it('answers with nothing when the words could not be understood', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { service, emit } = setUp(() => Promise.reject(new Error('secret words')));
    await service.listen({ folder, languages: ['en', 'es'] });
    service.frames(loud);
    service.frames(quiet);
    await service.idle();
    expect(emit).toHaveBeenLastCalledWith('voice:heard', { text: '' });
    expect(JSON.stringify(error.mock.calls)).not.toContain('secret');
    error.mockRestore();
  });

  it('lets go of the model files', async () => {
    const { service, engines } = setUp();
    await service.speak(line);
    await service.unload('speaking');
    await service.speak(line);
    expect(engines.speech).toHaveBeenCalledTimes(2);
  });
});

it.each([
  ['[Music]', ''],
  ['(applause) ', ''],
  ['Thanks for watching!', ''],
  ['...', ''],
  ['[Music] Hola.', 'Hola.'],
  ['おはよう。', 'おはよう。'],
  ['Gracias', 'Gracias'],
])('takes the words out of %j', (heard, words) => expect(realWords(heard)).toBe(words));

it('speaks without emoji and markup', () =>
  expect(speakable('**¡Hola!** 👩‍🏫  ¿Qué tal?')).toBe('¡Hola! ¿Qué tal?'));
