import { describe, expect, it } from 'vitest';
import { isEcho } from '@/voice/echo';
import { lips, loudness } from '@/voice/loudness';

const RATE = 16_000;
/** Loudness for each 100 ms. */
const sound = (...levels: number[]) =>
  Float32Array.from({ length: levels.length * 1_600 }, (_, i) => levels[Math.floor(i / 1_600)]!);

describe('lips', () => {
  it('finds where the sound starts and ends', () => {
    const heard = loudness(sound(0, 0, 0.4, 0.4, 0.2, 0), RATE);
    expect([heard.start, heard.end]).toEqual([200, 500]);
    expect(heard.at(250)).toBe(1);
    expect(heard.at(450)).toBeCloseTo(0.5);
    expect(heard.at(9_000)).toBe(0);
  });

  it('opens with loudness and closes in silence', () => {
    const shape = lips('aaaa.', loudness(sound(0, 0.4, 0.1, 0), RATE));
    expect(shape(50)).toEqual({});
    expect(shape(150).open).toBeGreaterThan(shape(250).open! * 1.5);
    expect(shape(350)).toEqual({});
  });

  it('keeps the lips together for m, however loud', () => {
    const shape = lips('mmmm', loudness(sound(0.4, 0.4), RATE));
    expect(shape(100)).toEqual({ press: 1 });
  });

  it('survives silence and no sound at all', () => {
    expect(lips('a', loudness(sound(0, 0), RATE))(100)).toEqual({});
    expect(lips('a', loudness(new Float32Array(0), RATE))(0)).toEqual({});
  });
});

it.each([
  ['Buenas noches', 'Buenas noches, Ana. ¿Cómo estás?', true],
  ['おはよう', 'おはようございます。', true],
  ['Wait, stop please', 'Buenas noches, Ana.', false],
  ['No, me llamo Pedro', '¿Te llamas Ana?', false],
])('hears %j during %j', (heard, line, echo) => expect(isEcho(heard, line)).toBe(echo));
