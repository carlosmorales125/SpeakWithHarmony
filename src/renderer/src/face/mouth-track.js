// Turns text into timed mouth shapes, in any script Harmony writes in.
export const mouthTrack = (() => {
  const S = {
    a: { open: .8 }, e: { open: .45, spread: .6 }, i: { open: .24, spread: 1 }, o: { open: .52, round: .75 }, u: { open: .24, round: 1 },
    m: { press: 1 }, f: { open: .08, tuck: 1 }, t: { open: .17, spread: .3, tongue: .6 }, s: { open: .13, spread: .55 }, k: { open: .3 }, w: { open: .14, round: 1 }, l: { open: .32, tongue: 1 }, _: {}
  };
  const L = {};
  const add = (k, chars) => { for (const c of chars) L[c] = k; };
  add('a', 'aаяαאاآَािাअआ'); add('e', 'eeеэєεηेैएऐəɛ'); add('i', 'iyиіїыйιυيىِिीइई'); add('o', 'oоёοωøœोौओऔ'); add('u', 'uуюوُुूउऊ');
  add('m', 'mbpмбпμβπםמבפبممپमबपभफ'); add('f', 'fvфвφוففवफ़'); add('t', 'tdnтднτδνתטדנتدنطضतदनटडणथध'); add('s', 'szcjxсзцчшщжσςζξשסזסצسزشصجسचजशसषछझ'); add('k', 'kgqhrкгхрκγχρכקגחהרقكغخحهرعकगहरखघ'); add('w', 'w'); add('l', 'lлλלلल');
  const KANA = 'aiueo', HAN = ['a', 'i', 'u', 'e', 'o', 'a', 'o', 'i'];
  const HV = ['a', 'e', 'a', 'e', 'o', 'e', 'o', 'e', 'o', 'a', 'e', 'e', 'o', 'u', 'o', 'e', 'i', 'u', 'u', 'i', 'i'];
  const kana = c => { // vowel of a hiragana/katakana letter
    const h = c >= 0x30a1 && c <= 0x30f6 ? c - 0x60 : c, ch = String.fromCharCode(h);
    const rows = ['ぁあかがさざただなはばぱまゃやらゎわ', 'ぃいきぎしじちぢにひびぴみり', 'ぅうくぐすずっつづぬふぶぷむゅゆるゔ', 'ぇえけげせぜてでねへべぺめれ', 'ぉおこごそぞとどのほぼぽもょよろを'];
    const v = rows.findIndex(r => r.includes(ch)); return v < 0 ? null : [KANA[v], /[まみむめもばびぶべぼぱぴぷぺぽ]/.test(ch)];
  };
  return text => {
    const out = []; let t = 0;
    const put = (k, d) => { out.push([t, S[k]]); t += d; };
    for (const raw of text.toLowerCase()) {
      const c = raw.codePointAt(0);
      if (c >= 0xac00 && c <= 0xd7a3) { const n = c - 0xac00, ini = n / 588 | 0, fin = n % 28; if ([6, 7, 8, 17].includes(ini)) put('m', .7); put(HV[(n % 588) / 28 | 0], 1.7); if (fin === 16 || fin === 17) put('m', .7); else if (fin) put('t', .5); continue; }
      if (c >= 0x4e00 && c <= 0x9fff) { put(c % 5 ? 't' : 'm', .7); put(HAN[c % 8], 2.1); continue; }
      const kn = kana(c); if (kn) { if (kn[1]) put('m', .6); put(kn[0], 1.6); continue; }
      if (/[.!?。！？؟।…]/.test(raw)) { put('_', 5); continue; }
      if (/[,;:、，،—–]/.test(raw)) { put('_', 3); continue; }
      if (/\s/.test(raw)) { t += .45; continue; }
      const b = raw.normalize('NFD')[0], k = L[raw] || L[b];
      if (/\p{M}/u.test(raw) && !k) continue;
      if (/\d/.test(raw)) { put('e', 2); put('t', 1.5); put('i', 1.5); continue; }
      if (k) put(k, 'aeiou'.includes(k) ? 1.35 : .8); else if (/\p{L}/u.test(raw)) put('k', .8);
    }
    out.push([t, S._]);
    return { units: t, at(u) { if (u >= t || u < 0) return S._; let lo = 0, hi = out.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; out[m][0] <= u ? lo = m : hi = m - 1; } return out[lo][1]; } };
  };
})();
