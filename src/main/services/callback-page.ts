import type { TaughtLanguage } from '@shared/languages';
import { textsIn } from './texts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (character) => ENTITIES[character]!);

/** The page the user's browser shows after they allow or refuse the connection. */
export function callbackPage(outcome: 'approved' | 'denied', language: TaughtLanguage): string {
  const { title, message } = textsIn(language).callback[outcome];
  return `<!doctype html>
<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
:root { color-scheme: dark; font: 1.125rem/1.6 system-ui, sans-serif; background: #3b0f16; color: #ffeceb; }
main { max-width: 34rem; margin: 15vh auto 0; padding: 0 1.5rem; }
h1 { line-height: 1.2; }
</style>
</head>
<body><main><h1>${escape(title)}</h1><p>${escape(message)}</p></main></body>
</html>`;
}
