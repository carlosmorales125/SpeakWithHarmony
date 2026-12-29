// Turns text into timed mouth shapes, in any script Harmony writes in.
window.mouthTrack = (() => {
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

// Speaks lines one after another and says which mouth shape belongs to this instant.
// Uses the page's voice when there is one, else the browser's own voices, else moves silently.
window.createVoice = function ({ onLine, onIdle }) {
  let tts = null, kind = 'silent', gen = 0, waiting = 0, cur = null, msPerUnit = 66, slow = false, chain = Promise.resolve(), voice = 'airy';
  const items = new Map(); let id = 0;
  const now = () => performance.now(), rate = () => slow ? .75 : 1;
  const begin = it => { finish(); cur = { it, t0: now(), ms: 0, seen: now(), live: false }; onLine(it.line); };
  const finish = () => { // learn the speaker's real pace from the line that just ended
    if (cur && cur.live && cur.ms > 900) { const m = cur.ms * rate() / cur.it.track.units; if (m > 30 && m < 140) msPerUnit += (m - msPerUnit) * .35; } cur = null;
  };
  const done = g => { if (g !== gen) return; if (--waiting <= 0) { waiting = 0; finish(); onIdle(); } };
  async function viaTts(it, g) {
    const line = { text: it.line.text, id: String(it.id), voice, rate: rate() };
    try { await tts.add([it.line.lang ? { ...line, language: it.line.lang } : line]); }
    catch (e) {
      if (g !== gen) return;
      const c = e && e.code;
      if (c === 'not_granted') { kind = pickVoice('en') ? 'browser' : 'silent'; return solo(it, g); }
      if (cur && cur.it === it) return; // was already heard
      return solo(it, g, true);
    }
  }
  const pickVoice = lang => { const v = (window.speechSynthesis?.getVoices() || []).filter(v => v.lang.toLowerCase().startsWith((lang || 'en').slice(0, 2))); return v.find(v => /samantha|female|monica|mónica|paulina|amelie|amélie|audrey|alice|anna|kyoko|yuna|tingting|luciana|joana|google/i.test(v.name)) || v[0]; };
  const solo = (it, g, mute) => (chain = chain.then(() => new Promise(res => {
    if (g !== gen) return res();
    begin(it);
    const quiet = () => { const end = it.track.units * msPerUnit / rate() + 150; const h = setInterval(() => { if (g !== gen || !cur || now() - cur.t0 > end) { clearInterval(h); res(); } }, 60); };
    const v = !mute && kind === 'browser' && pickVoice(it.line.lang);
    if (!v) return quiet();
    const u = new SpeechSynthesisUtterance(it.line.text); u.voice = v; u.lang = v.lang; u.rate = rate(); u.pitch = 1.08;
    u.onstart = () => { if (cur) cur.t0 = now(); }; u.onend = u.onerror = () => { if (cur) { cur.ms = now() - cur.t0; cur.live = true; } res(); };
    speechSynthesis.speak(u);
  })));
  return {
    get kind() { return kind; }, get speaking() { return waiting > 0; },
    use(t) {
      tts = t; kind = t ? 'claude' : 'browser';
      if (t) { t.onLine(({ id }) => { const it = items.get(String(id)); if (it) begin(it); }); t.onPosition(({ ms }) => { if (cur) { cur.ms = ms; cur.seen = now(); cur.live = true; } }); t.onState(({ state }) => { if (cur) cur.paused = state === 'paused'; }); }
    },
    set slow(v) { slow = v; }, set voice(v) { voice = v; },
    say(line) { const it = { line, id: ++id, track: mouthTrack(line.text) }, g = gen; items.set(String(it.id), it); waiting++; (kind === 'claude' ? viaTts(it, g) : solo(it, g)).then(() => done(g)); },
    stop() { gen++; waiting = 0; cur = null; items.clear(); chain = Promise.resolve(); try { tts?.stop()?.catch?.(() => {}); } catch {} window.speechSynthesis?.cancel(); onLine(null); },
    shape() {
      if (!cur || cur.paused) return null;
      const since = now() - cur.seen; if (cur.live && since > 1200) return null; // sound has stalled, so rest
      const ms = cur.live && kind === 'claude' ? cur.ms + since : now() - cur.t0;
      return cur.it.track.at((ms + 45) * rate() / msPerUnit);
    }
  };
};
