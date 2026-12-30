import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEGAL, legalLinks, parseLegal, renderLegal } from '@shared/legal';
import { PART_MODELS, VOICE_MODELS } from '@shared/voice';

describe('the legal texts', () => {
  it('have a version, and no HTML', () => {
    for (const { version, summary, body } of Object.values(LEGAL)) {
      expect(version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(summary).not.toBe('');
      expect(renderLegal(body)).toContain('<h2>');
    }
    expect(renderLegal('<script>alert(1)</script>')).not.toContain('<script');
    expect(() => parseLegal('# Hello')).toThrow();
  });

  it('say that they can change at any time, and that people are told and asked again', () => {
    for (const { body } of Object.values(LEGAL)) {
      expect(body).toMatch(/may change this \w+ at any time, and by accepting it you agree/);
      expect(body).toContain('we notify you in Harmony');
      expect(body).toContain('asks you to accept it before you go on');
    }
  });

  it('let only their own links be opened', () => {
    expect(legalLinks()).toContain('https://openrouter.ai/settings/privacy');
    expect(legalLinks()).not.toContain('https://example.com');
  });

  it('pass on every rule of the voice license, word for word', () => {
    const license = readFileSync('legal/licenses/supertonic-3.txt', 'utf8');
    const plain = (text: string) => text.replace(/[’]/g, "'").replace(/\s+/g, ' ');
    const rules = plain(license.slice(license.lastIndexOf('Attachment A')))
      .split(/ \([a-m]\) /)
      .slice(1)
      .map((rule) => rule.trim().replace(/[;.]$/, '').slice(1));
    expect(rules).toHaveLength(13);
    for (const rule of rules) expect(plain(LEGAL.terms.body)).toContain(rule);
  });

  it('name every server the speech models come from', () => {
    const models = Object.values(PART_MODELS).flat();
    const hosts = new Set(
      models.flatMap((model) => VOICE_MODELS[model].map(({ url }) => new URL(url).host)),
    );
    for (const host of hosts) expect(LEGAL.privacy.body).toContain(`\`${host}\``);
  });
});
