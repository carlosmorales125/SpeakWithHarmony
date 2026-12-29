import { describe, expect, it } from 'vitest';
import { mouthTrack } from '@/face/mouth-track';

const shapes = (text: string) => {
  const track = mouthTrack(text);
  return Array.from({ length: Math.ceil(track.units * 4) }, (_, i) => track.at(i / 4));
};

describe('mouthTrack', () => {
  // One language for each script Harmony teaches.
  it.each([
    'Hello, my name is Harmony',
    'Здравей, аз съм Хармония',
    'Γεια σου, με λένε Αρμονία',
    'مرحبا اسمي هارموني',
    'नमस्ते मेरा नाम हार्मनी है',
    'こんにちは、ハーモニーです',
    '안녕하세요 저는 하모니예요',
    'Xin chào, mình tên là Harmony',
  ])('opens and closes her mouth for %s', (text) => {
    const open = shapes(text).map((shape) => shape.open ?? 0);
    expect(Math.max(...open)).toBeGreaterThan(0.4);
    expect(new Set(open).size).toBeGreaterThan(2);
  });
  it('presses the lips for m, b and p', () => {
    expect(mouthTrack('mama').at(0).press).toBe(1);
  });
  it('rests when the line is over', () => {
    const track = mouthTrack('Hi!');
    expect(track.at(track.units + 1)).toEqual({});
  });
});
