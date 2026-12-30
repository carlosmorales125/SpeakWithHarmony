const words = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .split(/\s+/u)
    .filter(Boolean);

/**
 * Whether what was heard is Harmony's own line coming back from the speakers: nearly all its words
 * are in the line. Use it only for speech that began while she spoke. Later, a learner who says her
 * words is practising.
 */
export function isEcho(heard: string, line: string): boolean {
  // Scripts without spaces, such as Japanese, are compared by character.
  const spaceless = /[\u3040-\u30ff\u4e00-\u9fff]/u.test(line);
  const parts = (text: string) => (spaceless ? [...words(text).join('')] : words(text));
  const spoken = parts(line);
  const back = parts(heard);
  if (back.length === 0) return true;
  const shared = back.filter((part) => {
    const at = spoken.indexOf(part);
    if (at === -1) return false;
    spoken.splice(at, 1);
    return true;
  }).length;
  return shared / back.length >= 0.8;
}
