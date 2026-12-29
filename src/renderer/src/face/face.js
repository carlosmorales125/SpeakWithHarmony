// Harmony's face: draws the painted layers with WebGL and animates lips, eyes, brows and head.
// Swap the look by replacing assets/face; the numbers in EYES and MOUTH say where her features sit (1200x1200 space).
export function createFace(canvas, art) {
  const EYES = { y: 565, x: [517, 683], half: 47 }, MOUTH = { x: 600, y: 754 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opts = { alpha: false, antialias: true };
  // WebGL 2 can shrink the large layers smoothly (mipmaps); WebGL 1 can't at their size.
  const gl2 = canvas.getContext('webgl2', opts), gl = gl2 || canvas.getContext('webgl', opts);
  if (!gl) return null;

  const VS = `attribute vec2 p;uniform vec4 rect;uniform vec4 head;uniform vec4 body;varying vec2 uv;
  void main(){vec2 q=rect.xy+p*rect.zw;uv=p;float kind=body.x;float w=kind<.5?0.:1.-smoothstep(810.,1080.,q.y);
  vec2 e=vec2((q.x-600.)/200.,(q.y-590.)/330.);float z=0.;
  if(kind>1.5&&kind<2.5){z=95.*sqrt(max(0.,1.-dot(e,e)*.95));
    q.y+=body.y*34.*smoothstep(745.,850.,q.y)*body.w;
    q.y-=body.z*5.*exp(-pow((abs(q.x-600.)-118.)/45.,2.)-pow((q.y-660.)/45.,2.));}
  if(kind>2.5)z=26.;if(kind>.5&&kind<1.5)z=-22.;
  if(kind<.5)q=600.+(q-600.)*1.04-head.xy*vec2(14.,10.);
  q+=w*head.xy*(z+34.);
  float a=head.z*w;vec2 c=vec2(600.,930.);q=c+mat2(cos(a),sin(a),-sin(a),cos(a))*(q-c);
  if(kind>.5)q.y+=head.w*(1.-.4*w);
  gl_Position=vec4((q.x-600.)/492.,(590.-q.y)/492.,0.,1.);}`;
  const FS = `precision mediump float;varying vec2 uv;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,uv);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr); gl.useProgram(pr);
  const U = n => gl.getUniformLocation(pr, n), uRect = U('rect'), uHead = U('head'), uBody = U('body');
  const N = 48, v = [], ix = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push(i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const tex = src => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, src && gl2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    if (src) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (gl2) gl.generateMipmap(gl.TEXTURE_2D); } return t;
  };
  const layers = {}, full = [0, 0, 1200, 1200];
  const ready = Promise.all(Object.entries(art).map(async ([k, u]) => { const i = new Image(); i.src = u; await i.decode(); layers[k] = tex(i); }));

  const PAD = 3; // eyes and mouth are drawn at three times the 1200 space
  const pad = (x, y, w, h) => { const c = document.createElement('canvas'); c.width = w * PAD; c.height = h * PAD; const g = c.getContext('2d'); g.setTransform(PAD, 0, 0, PAD, -x * PAD, -y * PAD); g.lineCap = g.lineJoin = 'round'; return { c, g, rect: [x, y, w, h], t: tex() }; };
  const eyes = pad(435, 470, 330, 155), mouth = pad(505, 700, 190, 140);
  const clear = l => l.g.clearRect(...l.rect);
  const lin = (g, y0, y1, s) => { const r = g.createLinearGradient(0, y0, 0, y1); s.forEach(([o, c]) => r.addColorStop(o, c)); return r; };

  function drawEye(g, side, s) {
    const cx = EYES.x[side], cy = EYES.y, d = side ? 1 : -1, H = EYES.half;
    g.save(); g.translate(cx, cy); g.scale(d, 1); // +x now points to the outer corner
    const close = s.blink, up = 25.5 * (1 - s.squint * .25) * s.wide, low = 15 - s.squint * 5;
    const uy = -up + (up + low * .9) * close;
    const upper = (o = 0, k = 1) => [-H * .45 * k, (uy + o) * 1.18, H * .5 * k, (uy + o) * 1.2, H, -5];
    // eyelid skin, from the crease down to the lash line
    g.beginPath(); g.moveTo(-H - 1, 5); g.bezierCurveTo(-H * .6, -up - 22, H * .55, -up - 24, H + 5, -7); g.lineTo(H, -5);
    g.bezierCurveTo(H * .5, low * 1.2, -H * .45, low * 1.2, -H, 5); g.closePath();
    g.fillStyle = lin(g, -up - 16, low, [[0, side ? '#b4735a' : '#cd8d6d'], [.6, side ? '#c98765' : '#e2a67e'], [1, '#a9604f']]);
    g.shadowColor = '#7d3c36aa'; g.shadowBlur = 5 * PAD; g.fill(); g.shadowColor = 'transparent';
    // eyeball
    g.save(); g.beginPath(); g.moveTo(-H, 5); g.bezierCurveTo(...upper()); g.bezierCurveTo(H * .5, low * 1.25, -H * .45, low * 1.3, -H, 5); g.clip();
    g.fillStyle = lin(g, -26, 16, [[0, '#a98d86'], [.45, '#f3e6da'], [1, '#e9d2c4']]); g.fillRect(-60, -40, 120, 80);
    g.fillStyle = '#c9756a88'; g.beginPath(); g.ellipse(-H + 2, 5, 8, 6, 0, 0, 7); g.fill();
    const ix = d * s.gx * 11 - 1, iy = -5 + s.gy * 7, r = 22;
    let q = g.createRadialGradient(ix, iy + 5, 2, ix, iy, r);
    q.addColorStop(0, '#c98a45'); q.addColorStop(.5, '#8a4f24'); q.addColorStop(.86, '#4b2313'); q.addColorStop(1, '#220d0a');
    g.fillStyle = q; g.beginPath(); g.arc(ix, iy, r, 0, 7); g.fill();
    g.strokeStyle = '#efc07a55'; g.lineWidth = 1; for (let i = 0; i < 26; i++) { const a = i * .2417 + .1, k = 9 + (i % 3); g.beginPath(); g.moveTo(ix + Math.cos(a) * k, iy + Math.sin(a) * k); g.lineTo(ix + Math.cos(a) * 17.5, iy + Math.sin(a) * 17.5); g.stroke(); }
    g.fillStyle = '#120608'; g.beginPath(); g.arc(ix, iy, 8.4, 0, 7); g.fill();
    g.fillStyle = '#fffaf2'; g.beginPath(); g.arc(ix - d * 6, iy - 6.5, 4.2, 0, 7); g.fill();
    g.fillStyle = '#ffe9c699'; g.beginPath(); g.ellipse(ix + d * 6, iy + 8, 4, 2.4, -.5 * d, 0, 7); g.fill();
    g.strokeStyle = '#2a0f1466'; g.lineWidth = 15; g.beginPath(); g.moveTo(-H, 1); g.bezierCurveTo(...upper(-3)); g.stroke();
    g.restore();
    // lower lid
    g.strokeStyle = '#7a3a34aa'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-H, 5); g.bezierCurveTo(-H * .45, low * 1.3, H * .5, low * 1.25, H, -5); g.stroke();
    // upper lash line and lashes
    g.fillStyle = '#1b0a0e'; g.beginPath(); g.moveTo(-H - 1, 6); g.bezierCurveTo(-H * .45, uy * 1.18 - 3.2, H * .5, uy * 1.2 - 5, H + 10, -12 + close * 9);
    g.bezierCurveTo(H * .7, uy * .9 + 1, -H * .4, uy * 1.18 + 1, -H - 1, 6); g.fill();
    g.strokeStyle = '#1b0a0e'; g.lineWidth = 1.7;
    for (let i = 0; i < 9; i++) { const t = .3 + i * .083, m = 1 - t, b = upper(-2), x = -m * m * m * H + 3 * m * m * t * b[0] + 3 * m * t * t * b[2] + t * t * t * H, y = m * m * m * 5 + 3 * m * m * t * b[1] + 3 * m * t * t * b[3] + t * t * t * -5, L = 6 + i * .9, a = -1.75 + t * 1.35 + close * 1.9 * (1 - t * .55);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + .35) * L * .6, y + Math.sin(a + .35) * L * .6, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
    // crease
    g.strokeStyle = '#7a3730aa'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-H + 4, -6); g.bezierCurveTo(-H * .5, -up - 14 + close * 5, H * .5, -up - 17 + close * 5, H + 3, -12); g.stroke();
    // brow
    const by = -53 - s.brow * 9 + close * 1.5, inn = 10 + s.worry * 7;
    g.shadowColor = '#4a201c'; g.shadowBlur = 2.5 * PAD; g.fillStyle = '#42201bdd'; g.beginPath(); g.moveTo(-H - 2, by + 11 - inn);
    g.bezierCurveTo(-H * .4, by - 3 - inn * .4, H * .35, by - 11, H + 15, by + 9); g.bezierCurveTo(H * .4, by - 3, -H * .3, by + 9 - inn * .4, -H + 1, by + 20 - inn); g.closePath(); g.fill();
    g.shadowColor = 'transparent'; g.restore();
  }

  function drawMouth(g, s) {
    const { x: cx, y: cy } = MOUTH, o = s.open, hw = 51 + 9 * s.spread + 9 * s.smile - 19 * s.round, c = cy - 11 * s.smile + o * 3;
    const top = cy - 17 - 2 * s.round - o * 2 + s.press * 4, iu = cy + 1 - o * 5 + s.smile * 3.5, il = cy + 1 + o * 31 + s.smile * 4 - s.tuck * 3, bot = il + 18 - s.press * 5 - s.smile * 2 + s.round * 2;
    const L = cx - hw, R = cx + hw, k = .45 + s.round * .25;
    // shadow under the lower lip
    let q = g.createRadialGradient(cx, bot + 9, 1, cx, bot + 9, 30); q.addColorStop(0, '#8a433677'); q.addColorStop(1, '#8a433600');
    g.save(); g.translate(cx, 0); g.scale(1.2, 1); g.translate(-cx, 0); g.fillStyle = q; g.fillRect(cx - 40, bot - 20, 80, 60); g.restore();
    // inside
    const inner = () => { g.beginPath(); g.moveTo(L + 3, c); g.bezierCurveTo(cx - hw * k, iu - 1, cx - 9, iu - 2, cx, iu); g.bezierCurveTo(cx + 9, iu - 2, cx + hw * k, iu - 1, R - 3, c); g.bezierCurveTo(cx + hw * .55, il + 1, cx + hw * .3, il, cx, il); g.bezierCurveTo(cx - hw * .3, il, cx - hw * .55, il + 1, L + 3, c); g.closePath(); };
    g.save(); inner(); g.clip(); g.fillStyle = lin(g, iu, il, [[0, '#2a070d'], [1, '#5a161d']]); g.fillRect(L, iu - 10, hw * 2, 70);
    if (o > .04) {
      g.fillStyle = '#c2575c'; g.beginPath(); g.ellipse(cx, il + 5 - o * 2 - s.tongue * 14, hw * .56, 6 + o * 9, 0, 0, 7); g.fill();
      const th = Math.min(11, 4 + o * 13), tw = hw * .78; g.fillStyle = lin(g, iu - 4, iu + th, [[0, '#b99a8c'], [.5, '#fbf1e4'], [1, '#e9d8c6']]);
      g.beginPath(); g.moveTo(cx - tw, iu - 6); g.lineTo(cx + tw, iu - 6); g.quadraticCurveTo(cx + tw * .8, iu + th, cx, iu + th); g.quadraticCurveTo(cx - tw * .8, iu + th, cx - tw, iu - 6); g.fill();
      g.strokeStyle = '#a98a7a44'; g.lineWidth = 1; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(cx + i * 9.5, iu - 5); g.lineTo(cx + i * 9.3, iu + th - 1.5 - Math.abs(i)); g.stroke(); }
    }
    g.restore();
    g.shadowBlur = 2.5 * PAD;
    // upper lip
    g.shadowColor = '#a5464a'; g.fillStyle = lin(g, top, iu + 3, [[0, '#c4585a'], [.55, '#a93b44'], [1, '#7c2230']]);
    g.beginPath(); g.moveTo(L, c); g.bezierCurveTo(cx - hw * .6, cy - 8 - o * 3, cx - 24, top - 1, cx - 12, top); g.quadraticCurveTo(cx - 4, top + 1, cx, top + 5); g.quadraticCurveTo(cx + 4, top + 1, cx + 12, top); g.bezierCurveTo(cx + 24, top - 1, cx + hw * .6, cy - 8 - o * 3, R, c);
    g.bezierCurveTo(cx + hw * k, iu, cx + 9, iu - 1, cx, iu + 2); g.bezierCurveTo(cx - 9, iu - 1, cx - hw * k, iu, L, c); g.fill();
    // lower lip
    g.shadowColor = '#b9545a'; g.fillStyle = lin(g, il - 2, bot + 1, [[0, '#a93c46'], [.35, '#d3646a'], [.7, '#c4545b'], [1, '#97373f']]);
    g.beginPath(); g.moveTo(L + 1, c); g.bezierCurveTo(cx - hw * .55, il + 1, cx - hw * .3, il, cx, il); g.bezierCurveTo(cx + hw * .3, il, cx + hw * .55, il + 1, R - 1, c); g.bezierCurveTo(cx + hw * .72, bot - 5, cx + hw * .4, bot + 1, cx, bot + 1); g.bezierCurveTo(cx - hw * .4, bot + 1, cx - hw * .72, bot - 5, L + 1, c); g.fill();
    g.shadowColor = '#ffd9cf'; g.shadowBlur = 3 * PAD; g.fillStyle = '#ffd5cb77'; g.beginPath(); g.ellipse(cx - 9, il + 8, hw * .26, 2.6, .03, 0, 7); g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent';
    if (o < .1) { g.strokeStyle = '#4f121ccc'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(L + 1, c); g.bezierCurveTo(cx - hw * k, iu, cx - 9, iu - 1, cx, iu + 2); g.bezierCurveTo(cx + 9, iu - 1, cx + hw * k, iu, R - 1, c); g.stroke(); }
    // corners
    for (const x of [L, R]) { q = g.createRadialGradient(x, c, 0, x, c, 8); q.addColorStop(0, '#6e2a2a99'); q.addColorStop(1, '#6e2a2a00'); g.fillStyle = q; g.fillRect(x - 9, c - 9, 18, 18); }
  }

  const REST = { open: 0, spread: 0, round: 0, press: 0, tuck: 0, tongue: 0 };
  const MOODS = { warm: { smile: .5, brow: .1, squint: .15 }, delighted: { smile: 1, brow: .6, squint: .5 }, curious: { smile: .25, brow: .8, tilt: .05 }, encouraging: { smile: .7, brow: .35, squint: .25, tilt: -.03 }, thinking: { smile: .1, brow: .3, worry: .4 }, gentle: { smile: .35, worry: .45, tilt: .04 } };
  const s = { ...REST, smile: .4, brow: 0, squint: 0, worry: 0, blink: 0, wide: 1, gx: 0, gy: 0 }, m = { yaw: 0, pitch: 0, roll: 0 };
  let mood = 'warm', mode = 'idle', shape = REST, look = [0, 0], nextLook = 0, nextBlink = 1800, blinkAt = -1e9, energy = 0, last = 0;
  const near = (o, k, to, dt, tau) => { o[k] += (to - o[k]) * (1 - Math.exp(-dt / tau)); };
  const upload = l => { gl.bindTexture(gl.TEXTURE_2D, l.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, l.c); };
  const draw = (t, r, kind, breath, follow = 1) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4fv(uRect, r); gl.uniform4f(uHead, m.yaw, m.pitch, m.roll, breath); gl.uniform4f(uBody, kind, s.open, s.smile, follow); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); };

  function frame(now) {
    const dt = Math.min(60, now - last || 16); last = now;
    const M = { smile: .3, brow: 0, squint: 0, worry: 0, tilt: 0, ...MOODS[mood] };
    if (now > nextBlink) { blinkAt = now; nextBlink = now + (Math.random() < .15 ? 260 : 2200 + Math.random() * 3600); }
    const b = (now - blinkAt) / 190; s.blink = b < 1 ? Math.sin(Math.min(1, b) * Math.PI) ** .8 : 0;
    if (now > nextLook) { nextLook = now + 900 + Math.random() * 2600; const away = Math.random() < (mode === 'speaking' ? .25 : .12); look = away ? [Math.random() * 1.2 - .6, Math.random() * .7 - .4] : [Math.random() * .12 - .06, Math.random() * .1 - .05]; }
    const eye = mode === 'thinking' ? [-.6, -.75] : look;
    near(s, 'gx', eye[0], dt, 45); near(s, 'gy', eye[1], dt, 45);
    for (const k in REST) near(s, k, shape[k] || 0, dt, k === 'press' ? 22 : 42);
    near(s, 'smile', M.smile * (mode === 'speaking' ? .6 : 1), dt, 260);
    near(s, 'brow', M.brow + energy * .5 + (mode === 'listening' ? .35 : 0), dt, 160); near(s, 'squint', M.squint, dt, 260); near(s, 'worry', M.worry, dt, 260);
    energy += ((shape.open || 0) - energy) * (1 - Math.exp(-dt / 220));
    const T = now / 1000, a = still ? 0 : 1, sp = mode === 'speaking' ? 1 : .35;
    near(m, 'yaw', a * (Math.sin(T * .53) * .07 + Math.sin(T * 1.31) * .06 * sp) + (mode === 'thinking' ? -.12 : 0), dt, 180);
    near(m, 'pitch', a * (Math.sin(T * .41 + 1) * .04 + energy * .16 * sp + (mode === 'listening' ? Math.max(0, Math.sin(T * 2.1)) ** 6 * .16 : 0)) + (mode === 'thinking' ? -.08 : 0), dt, 130);
    near(m, 'roll', a * (Math.sin(T * .37 + 2) * .012 + Math.sin(T * .9) * .012 * sp) + M.tilt * .7 + (mode === 'listening' ? .045 : 0), dt, 260);
    render(a * Math.sin(T * 1.25) * 2.4);
  }
  function render(breath) {
    clear(eyes); drawEye(eyes.g, 0, s); drawEye(eyes.g, 1, s); upload(eyes);
    clear(mouth); drawMouth(mouth.g, s); upload(mouth);
    const px = Math.min(2000, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))) || 600;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    gl.viewport(0, 0, px, px);
    draw(layers.bg, full, 0, 0); draw(layers.back, full, 1, breath); draw(layers.face, full, 2, breath);
    draw(mouth.t, mouth.rect, 2, breath, 0); draw(eyes.t, eyes.rect, 2, breath, 0); draw(layers.front, full, 3, breath);
  }
  const face = {
    ready, set mood(v) { if (MOODS[v]) mood = v; }, set mode(v) { mode = v; }, set shape(v) { shape = v || REST; },
    onframe: null,
    pose(o) { Object.assign(s, o); Object.assign(m, o.head || {}); render(0); }, // for stills
    start() {
      let id = 0;
      const f = t => { face.onframe?.(t); frame(t); id = requestAnimationFrame(f); };
      id = requestAnimationFrame(f);
      return () => cancelAnimationFrame(id);
    }
  };
  return face;
}
