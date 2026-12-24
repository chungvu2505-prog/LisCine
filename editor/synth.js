/* Dàn nhạc: đọc bản soạn của compose.js rồi thu thành AudioBuffer ngay trong máy. Nhạc cụ thật lấy từ assets/music, tiếng điện tử tổng hợp tại chỗ. */
import { BANK } from "./bank.js";
import { random, compose } from "./compose.js";
const RATE = 44100, hz = n => 440 * 2 ** ((n - 69) / 12), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), store = new Map();
/* Âm lượng, thời gian vào, thời gian tắt của từng nhạc cụ thu sẵn. */
const PLAYER = {
  piano: [0.5, 0.002, 0.28], soft: [0.52, 0.004, 0.4], rhodes: [0.42, 0.003, 0.25], marimba: [0.46, 0.001, 0.5], vibes: [0.34, 0.002, 0.7], nylon: [0.5, 0.002, 0.3], steel: [0.42, 0.002, 0.3], muted: [0.44, 0.001, 0.2], clean: [0.4, 0.001, 0.14], drive: [0.24, 0.004, 0.2],
  upright: [0.66, 0.002, 0.14], ebass: [0.6, 0.002, 0.1], strings: [0.26, 0.16, 0.6], violin: [0.3, 0.09, 0.45], cello: [0.4, 0.08, 0.5], pizz: [0.5, 0.001, 0.4], harp: [0.46, 0.001, 0.9], brass: [0.27, 0.03, 0.3], horn: [0.34, 0.07, 0.45], choir: [0.26, 0.2, 0.8], flute: [0.3, 0.05, 0.3], guzheng: [0.46, 0.001, 0.9], bamboo: [0.3, 0.05, 0.4], trumpet: [0.3, 0.03, 0.3], taiko: [0.75, 0.001, 0.8],
  legato: [0.3, 0.28, 0.7], ooh: [0.26, 0.24, 0.8], tremolo: [0.26, 0.12, 0.5], panflute: [0.36, 0.05, 0.28], oboe: [0.3, 0.05, 0.26], kalimba: [0.5, 0.001, 0.7], dulcimer: [0.4, 0.001, 0.8], timpani: [0.7, 0.001, 0.9]
};
const DRUM = { kick: 0.95, snare: 0.62, clap: 0.5, rim: 0.5, hat: 0.34, open: 0.3, shaker: 0.4, tamb: 0.34, crash: 0.34, ride: 0.3, tomhi: 0.6, tomlo: 0.66, conga: 0.5, congalo: 0.5, block: 0.42, blocklo: 0.4, tri: 0.2, splash: 0.26, tap: 0.55, swirl: 0.4, cym: 0.4, bass: 0.9 };
const SENDS = { pad: 0.55, tune: 0.42, low: 0.02, beat: 0.12, fx: 0.4 };

async function load(name, ctx) {
  if (store.has(name)) return store.get(name);
  const job = (async () => {
    const res = await fetch(new URL(`../assets/music/${name}.mp3`, import.meta.url));
    if (!res.ok) throw new Error(name);
    const whole = await ctx.decodeAudioData(await res.arrayBuffer()), x = whole.getChannelData(0), marks = BANK[name], rate = whole.sampleRate;
    /* Mỗi trình duyệt chèn một khoảng lặng khác nhau ở đầu tệp MP3: đo lại rồi bù. */
    let peak = 0;
    const until = Math.min(x.length, Math.floor((marks[0][1] + marks[0][2]) * rate));
    for (let i = 0; i < until; i++) peak = Math.max(peak, Math.abs(x[i]));
    let first = 0;
    while (first < until && Math.abs(x[first]) < peak * 0.015) first++;
    const slip = first - Math.round(marks[0][1] * rate) - 50, out = new Map();
    for (const [key, start, len] of marks) {
      const from = Math.max(0, Math.round(start * rate) + (Math.abs(slip) < rate * 0.1 ? slip : 0)), n = Math.min(x.length - from, Math.round(len * rate)), b = ctx.createBuffer(1, Math.max(1, n), rate), d = b.getChannelData(0);
      d.set(x.subarray(from, from + n));
      for (let i = 0; i < 40 && i < n; i++) d[i] *= i / 40;
      out.set(key, b);
    }
    return out;
  })();
  store.set(name, job);
  job.catch(() => store.delete(name));
  return job;
}
/* Tiếng kéo và thổi được ngân dài hơn mẫu thu: nối vòng phần giữa bằng đoạn chồng mờ, để hợp âm không tắt giữa chừng. */
const SUSTAIN = new Set(["legato", "strings", "violin", "cello", "horn", "brass", "choir", "ooh", "tremolo", "panflute", "oboe", "bamboo", "flute"]), long = new WeakMap();
export function sustain(x, need, rate) {
  if (x.length >= need) return x;
  const from = Math.floor(x.length * 0.3), to = Math.floor(x.length * 0.8), fade = Math.floor(Math.min(0.5 * rate, (to - from) * 0.4)), body = to - from - fade, out = new Float32Array(need);
  out.set(x.subarray(0, to));
  for (let at = to - fade; at < need; at += body) for (let i = 0; i < body + fade && at + i < need; i++) { const q = Math.min(1, i / fade), v = x[from + i]; out[at + i] = i < fade ? out[at + i] * Math.cos(q * Math.PI / 2) + v * Math.sin(q * Math.PI / 2) : v; }
  return out;
}
const nearest = (map, n) => { let best = null; for (const k of map.keys()) if (best === null || Math.abs(k - n) < Math.abs(best - n)) best = k; return best; };
const bankOf = (l, i) => l === "beat" ? i.startsWith("taiko.") ? "taiko" : "drums" : BANK[i] ? i : null;

export async function renderSong(song, { signal, raw = false } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(song.total * RATE), RATE), need = [...new Set(song.events.map(e => bankOf(e.l, e.i)).filter(Boolean))], banks = new Map();
  await Promise.all(need.map(async n => { try { banks.set(n, await load(n, ctx)); } catch { banks.set(n, null); } }));
  if (signal?.aborted) return null;
  const missing = need.filter(n => !banks.get(n)), space = song.controls.space / 100, rand = random(song.seed + 5), { sound } = song;
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filter = (type, freq, q = 0.7, db = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = db; return f; };
  /* ---------- Bàn trộn ---------- */
  const arc = gain(1), glue = ctx.createDynamicsCompressor(), room = gain(sound.verb * 1.5), verb = ctx.createConvolver();
  Object.assign(glue.threshold, { value: -20 }); glue.ratio.value = 2.2; glue.attack.value = 0.02; glue.release.value = 0.22; glue.knee.value = 12;
  verb.buffer = hall(ctx, 1.3 + sound.verb * 6, rand);
  /* Dải trung luôn chừa chỗ cho lời thoại và tiếng thật; càng làm nền thì khoét càng sâu. */
  const mid = filter("peaking", 1900, 0.75, -2 - 7 * Math.max(0, 1 - space * 1.7)), air = filter("highshelf", 7500, 0.7, sound.dusty ? -9 : 1.5), floor = filter("highpass", 28), warm = filter("lowshelf", 160, 0.7, 1);
  arc.connect(floor); floor.connect(warm); warm.connect(mid); mid.connect(air); air.connect(glue); glue.connect(ctx.destination);
  verb.connect(room); room.connect(arc);
  const level = { pad: 0.5, tune: 0.8 + 0.4 * space, low: 0.56, beat: 0.86 - 0.24 * Math.max(0, 0.4 - space), fx: 0.42 }, bus = {}, pump = gain(1, arc);
  for (const l of Object.keys(level)) { bus[l] = gain(level[l], l === "beat" || l === "fx" ? arc : pump); const send = gain(SENDS[l] * (l === "beat" && ["taiko.36"].includes(sound.kick) ? 3 : 1)), cut = filter("highpass", l === "beat" ? 300 : 180); bus[l].connect(send); send.connect(cut); cut.connect(verb); }
  /* Lớp nền và giai điệu không tranh dải trầm với bass. */
  const padIn = filter("highpass", 170), tuneIn = filter("highpass", 95), input = { pad: padIn, tune: tuneIn, low: bus.low, beat: bus.beat, fx: bus.fx };
  padIn.connect(bus.pad); tuneIn.connect(bus.tune);
  /* Tiếng vọng theo phách cho giai điệu. */
  const echo = ctx.createDelay(2), back = gain(0.28), wet = gain(0.16 + sound.verb * 0.25, bus.tune), dull = filter("lowpass", 2400);
  echo.delayTime.value = Math.min(1.9, 45 / song.bpm); echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(wet);
  /* Âm lượng theo bốn chặng, giảm dần ở kết. */
  const lift = song.film ? { intro: 0.62, bodyA: 0.78, bodyB: 0.9, climax: 1.1, outro: 0.82 } : { intro: 0.74, bodyA: 0.84, bodyB: 0.92, climax: 1.06, outro: 0.9 }, flat = song.controls.arc === "flat";
  arc.gain.setValueAtTime(flat ? 0.88 : lift.intro, 0);
  for (const s of song.sections) { const v = flat ? 0.92 : lift[s.id]; arc.gain.setValueAtTime(arc.last ?? (flat ? 0.88 : lift.intro), Math.max(0, s.start - 0.12)); arc.gain.linearRampToValueAtTime(v, s.start + 0.02); arc.last = v; }
  arc.gain.setValueAtTime(arc.last, song.resolve);
  arc.gain.setTargetAtTime(0.42, song.resolve + 0.5, 1.5);
  arc.gain.setValueAtTime(0.42 + (arc.last - 0.42) * Math.exp(-(song.total - 1.6 - song.resolve - 0.5) / 1.5), song.total - 1.6);
  arc.gain.linearRampToValueAtTime(0, song.total - 0.03);
  if (sound.duck) { let last = -1; const back = Math.min(0.32, 33 / song.bpm); for (const e of song.events) if (e.i === sound.kick && e.t - last > 0.12 && e.v > 0.35) { pump.gain.setTargetAtTime(1 - sound.duck, e.t, 0.006); pump.gain.setTargetAtTime(1, e.t + 0.05, back / 2.2); last = e.t; } }

  const noise = ctx.createBuffer(1, RATE * 2, RATE), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1;
  const wantsEcho = new Set(["pluck", "bell", "leadsoft", "muted", "clean", "vibes", "flute", "bamboo", "guzheng", "marimba", "trumpet"]);

  const osc = (type, freq, cents, t, stop, to, v = 1) => { const o = ctx.createOscillator(), g = gain(v, to); o.type = type; o.frequency.value = freq; o.detune.value = cents; o.connect(g); o.start(t); o.stop(Math.min(song.total, stop)); return o; };
  const FX = {
    riser(e) { const s = ctx.createBufferSource(), f = filter("bandpass", 300, 1.1), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.frequency.setValueAtTime(350, e.t); f.frequency.exponentialRampToValueAtTime(6500, e.t + e.d); g.gain.setValueAtTime(0.0001, e.t); g.gain.exponentialRampToValueAtTime(0.42 * e.v, e.t + e.d * 0.97); g.gain.linearRampToValueAtTime(0, e.t + e.d); s.connect(f); f.connect(g); g.connect(bus.fx); s.start(e.t); s.stop(e.t + e.d); const h = ctx.createGain(), o = osc("sawtooth", hz(song.key + 12), 0, e.t, e.t + e.d, h, 0.5), lp = filter("lowpass", 1800); o.frequency.exponentialRampToValueAtTime(hz(song.key + 24), e.t + e.d); h.gain.setValueAtTime(0.0001, e.t); h.gain.exponentialRampToValueAtTime(0.09 * e.v, e.t + e.d * 0.97); h.gain.linearRampToValueAtTime(0, e.t + e.d); h.connect(lp); lp.connect(bus.fx); },
    swell(e) { const s = ctx.createBufferSource(), f = filter("highpass", 2600), g = ctx.createGain(); s.buffer = noise; s.loop = true; g.gain.setValueAtTime(0.0001, e.t); g.gain.exponentialRampToValueAtTime(0.2 * e.v, e.t + e.d * 0.98); g.gain.linearRampToValueAtTime(0, e.t + e.d); s.connect(f); f.connect(g); g.connect(bus.fx); s.start(e.t); s.stop(e.t + e.d); },
    impact(e) { const g = ctx.createGain(), o = osc("sine", 95, 0, e.t, e.t + e.d, g); o.frequency.setValueAtTime(95, e.t); o.frequency.exponentialRampToValueAtTime(34, e.t + 0.7); g.gain.setValueAtTime(1.1 * e.v, e.t); g.gain.exponentialRampToValueAtTime(0.0001, e.t + e.d); g.connect(bus.fx); const s = ctx.createBufferSource(), f = filter("lowpass", 2500), h = ctx.createGain(); s.buffer = noise; f.frequency.setValueAtTime(3500, e.t); f.frequency.exponentialRampToValueAtTime(200, e.t + 0.6); h.gain.setValueAtTime(0.5 * e.v, e.t); h.gain.exponentialRampToValueAtTime(0.0001, e.t + 0.8); s.connect(f); f.connect(h); h.connect(bus.fx); s.start(e.t); s.stop(e.t + 0.85); },
    bloom(e) { const g = ctx.createGain(); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.4 * e.v, e.t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, e.t + e.d); osc("sine", hz(song.key - 12), 0, e.t, e.t + e.d, g); osc("sine", hz(song.key), 0, e.t, e.t + e.d, g, 0.3); g.connect(bus.fx); }
  };
  /* Trộn từng nốt thẳng vào các rãnh rồi mới đưa qua bàn trộn: nhanh hơn nhiều lần so với mỗi nốt một chuỗi nút âm thanh. */
  const size = Math.ceil(song.total * RATE), track = { pad: [new Float32Array(size), new Float32Array(size)], tune: [new Float32Array(size), new Float32Array(size)], low: [new Float32Array(size)], beat: [new Float32Array(size), new Float32Array(size)] }, sent = new Float32Array(size), made = new Map();
  let count = 0;
  for (const e of song.events) {
    if (e.t >= song.total - 0.05) continue;
    if (e.l === "fx") { FX[e.i](e); continue; }
    if (++count % 60 === 0) { await new Promise(r => setTimeout(r)); if (signal?.aborted) return null; }
    const bank = bankOf(e.l, e.i), has = bank && banks.get(bank), drum = e.l === "beat", to = track[e.l], send = e.l === "tune" && wantsEcho.has(e.i) ? sent : null;
    if (has) {
      const key = drum ? bank === "taiko" ? Number(e.i.slice(6)) : e.i : nearest(has, e.n), buffer = has.get(key);
      if (!buffer) continue;
      const wide = ["strings", "choir", "legato", "ooh", "tremolo"].includes(e.i) ? [-0.6, 0.6] : [e.p], [vol, attack, release] = drum ? [bank === "taiko" ? 0.8 : DRUM[e.i.split(".")[1]] ?? 0.4, 0, 0.2] : PLAYER[e.i];
      wide.forEach((p, i) => {
        const pair = wide.length > 1, rate = (drum ? 1 : 2 ** ((e.n - key) / 12) * (pair ? 1 + (i ? 0.0032 : -0.0032) : 1)) * buffer.sampleRate / RATE, room = buffer.length / buffer.sampleRate / rate;
        /* Đánh nhẹ thì tiếng tối hơn, đánh mạnh thì sáng hơn, như nhạc cụ thật. */
        let x = buffer.getChannelData(0), space = room;
        if (!drum && SUSTAIN.has(e.i) && song.film && e.d > room - release * 1.2) { const need = Math.ceil((e.d + release * 2.6 + 0.2) * rate * RATE); if ((long.get(buffer)?.length || 0) < need) long.set(buffer, sustain(x, need, buffer.sampleRate)); x = long.get(buffer); space = x.length / RATE / rate; }
        lay(to, send, x, { shape: e.s, vib: e.vib, bend: e.bend, phase: e.t * 7 + i, t: e.t, rate, vol: vol * e.v ** 1.25 * (pair ? 0.72 : 1), attack: e.a ?? attack, release, hold: drum ? space : Math.min(e.d, Math.max(0.05, space - release * 1.2)), pan: p, skip: pair && i ? 0.031 : 0, dark: drum ? 7000 + 11000 * e.v : clamp((e.i === "soft" ? 1400 : 3200) + 12000 * e.v ** 1.4 + hz(e.n) * 2, 900, 18000) });
      });
    } else if (!drum) {
      const kind = VOICE_NAMES.has(e.i) ? e.i : e.l === "pad" ? "warm" : e.l === "low" ? "synthbass" : "pluck", d = Math.ceil(e.d * 20) / 20, v = Math.max(0.1, Math.round(e.v * 8) / 8), id = [kind, e.n, d, v].join();
      if (!made.has(id)) made.set(id, await note(kind, e.n, d, v));
      lay(to, send, made.get(id), { t: e.t, rate: 1, vol: e.v / v, attack: 0, release: 0.2, hold: 99, pan: ["warm", "saws", "glass"].includes(kind) ? e.p * 1.4 : e.p, skip: 0, dark: 0 });
    }
  }
  const play = (chans, to) => { const b = ctx.createBuffer(chans.length, size, RATE), n = ctx.createBufferSource(); chans.forEach((x, c) => b.copyToChannel(x, c)); n.buffer = b; n.connect(to); n.start(0); };
  for (const l of Object.keys(track)) play(track[l], input[l]);
  play([sent], echo);
  /* Tiếng đĩa than rất nhỏ cho dòng lo-fi. */
  if (sound.dusty) { const b = ctx.createBuffer(1, RATE * 4, RATE), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (rand() - 0.5) * 0.012 + (rand() < 0.00012 ? (rand() - 0.5) * 0.6 : 0); const s = ctx.createBufferSource(), f = filter("bandpass", 2400, 0.4); s.buffer = b; s.loop = true; s.connect(f); f.connect(gain(0.35, arc)); s.start(0); s.stop(song.total); }
  const out = await ctx.startRendering();
  if (signal?.aborted) return null;
  if (raw) return out;
  balance(out, song);
  const even = await tone(out, song);
  master(even, -25 + 10 * space);
  return Object.assign(even, { missing });
}
/* Đặt một nốt vào rãnh: đổi cao độ, lọc sáng tối, vào ra mềm, đặt trái phải. */
function lay(to, send, x, { t, rate, vol, attack, release, hold, pan, skip, dark, shape = null, vib = 0, bend = 0, phase = 0 }) {
  const from = Math.round(t * RATE), end = to[0].length, len = Math.min(end - from, Math.floor((x.length - 3 - skip * RATE) / rate), Math.floor((hold + release * 2.4) * RATE)), side = (clamp(pan, -1, 1) + 1) * Math.PI / 4, left = to.length > 1 ? Math.cos(side) * 1.2 * vol : vol, right = Math.sin(side) * 1.2 * vol, L = to[0], R = to[1];
  const up = attack > 0.01 ? Math.min(attack, hold * 0.5) * RATE : 0, off = Math.max(hold, attack) * RATE, fall = Math.exp(-3 / (release * RATE)), k = dark ? 1 - Math.exp(-2 * Math.PI * Math.min(dark, 20000) / RATE) : 1;
  let pos = skip * RATE, env = 1, low = 0, turn = 1, swell = 1;
  const live = vib || bend, body = Math.max(1, hold * RATE);
  for (let i = 0; i < len; i++, pos += rate * turn) {
    /* Sắc thái: tiếng dâng hoặc lắng ngay trong một nốt, rung vào muộn, luyến từ dưới lên. */
    if (i % 32 === 0) { const s = i / RATE; if (shape) swell = shape[0] + (shape[1] - shape[0]) * Math.min(1, i / body); if (live) turn = 2 ** ((vib * Math.min(1, Math.max(0, (s - 0.28) / 0.5)) * Math.sin(2 * Math.PI * 5.1 * s + phase) + bend * Math.exp(-s / 0.055)) / 1200); }
    if (pos >= x.length - 3) break;
    const n = pos | 0, f = pos - n, a = x[n], b = x[n + 1], c0 = x[n ? n - 1 : 0], d = x[n + 2];
    /* Nội suy bậc ba để tiếng không bị đục khi đổi cao độ. */
    const s = a + 0.5 * f * (b - c0 + f * (2 * c0 - 5 * a + 4 * b - d + f * (3 * (a - b) + d - c0)));
    if (i > off) env *= fall;
    low += k * (s - low);
    const v = low * env * swell * (i < up ? i / up : 1) * (len - i < 200 ? (len - i) / 200 : 1);
    L[from + i] += v * left;
    if (R) R[from + i] += v * right;
    if (send) send[from + i] += v * vol;
  }
}
/* Thu sẵn một nốt điện tử trong ngữ cảnh ngắn, dùng lại cho mọi lần lặp. */
const VOICE_NAMES = new Set(["warm", "glass", "saws", "pluck", "bell", "leadsoft", "synthbass", "sub", "organ"]);
async function note(kind, n, d, v) {
  const ctx = new OfflineAudioContext(1, Math.ceil((d + 2.3) * RATE), RATE);
  voices(ctx)[kind]({ t: 0, d, n, v }, ctx.destination);
  return (await ctx.startRendering()).getChannelData(0);
}
function voices(ctx) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filter = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  const osc = (type, freq, cents, t, stop, to, v = 1) => { const o = ctx.createOscillator(), g = gain(v, to); o.type = type; o.frequency.value = freq; o.detune.value = cents; o.connect(g); o.start(t); o.stop(stop); return o; };
  return {
    warm(e, out) { const stop = e.t + e.d + 1.2, f = filter("lowpass", 500, 0.5), g = ctx.createGain(), a = Math.min(0.5, e.d * 0.35); f.frequency.setValueAtTime(380 + hz(e.n) * 0.6, e.t); f.frequency.linearRampToValueAtTime(700 + 900 * e.v + hz(e.n), e.t + e.d * 0.6); f.frequency.linearRampToValueAtTime(450 + hz(e.n) * 0.6, e.t + e.d); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.105 * e.v, e.t + a); g.gain.setTargetAtTime(0, e.t + e.d, 0.32); osc("sawtooth", hz(e.n), -7, e.t, stop, f, 0.5); osc("sawtooth", hz(e.n), 8, e.t, stop, f, 0.5); osc("triangle", hz(e.n) / 2, 2, e.t, stop, f, 0.45); f.connect(g); g.connect(out); },
    glass(e, out) { const stop = e.t + e.d + 1.6, g = ctx.createGain(); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.05 * e.v, e.t + Math.min(0.9, e.d * 0.4)); g.gain.setTargetAtTime(0, e.t + e.d, 0.45); osc("sine", hz(e.n), 0, e.t, stop, g); osc("sine", hz(e.n), 9, e.t, stop, g, 0.7); osc("sine", hz(e.n) * 2.002, 0, e.t, stop, g, 0.22); osc("triangle", hz(e.n) * 1.001, -8, e.t, stop, g, 0.3); g.connect(out); },
    saws(e, out) { const short = e.d < 0.6, stop = e.t + e.d + 0.7, f = filter("lowpass", 900, 0.6), g = ctx.createGain(); f.frequency.setValueAtTime(short ? 4200 * e.v + 900 : 700 + 900 * e.v, e.t); f.frequency.linearRampToValueAtTime(short ? 1100 : 1500 + 2600 * e.v, e.t + e.d * 0.8); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.072 * e.v, e.t + (short ? 0.008 : 0.09)); g.gain.setTargetAtTime(0, e.t + e.d, short ? 0.07 : 0.16); for (const c of [-14, -5, 5, 13]) osc("sawtooth", hz(e.n), c, e.t, stop, f, 0.4); f.connect(g); g.connect(out); },
    pluck(e, out) { const stop = e.t + 0.9, f = filter("lowpass", 1000, 2.2), g = ctx.createGain(); f.frequency.setValueAtTime(700 + 4800 * e.v, e.t); f.frequency.exponentialRampToValueAtTime(420, e.t + 0.32); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.2 * e.v, e.t + 0.004); g.gain.setTargetAtTime(0, e.t + 0.03, 0.13); osc("sawtooth", hz(e.n), -6, e.t, stop, f, 0.55); osc("square", hz(e.n), 6, e.t, stop, f, 0.35); f.connect(g); g.connect(out); },
    bell(e, out) { const stop = e.t + 2.2, g = ctx.createGain(), o = ctx.createOscillator(), m = ctx.createOscillator(), depth = ctx.createGain(), f = hz(e.n); o.frequency.value = f; m.frequency.value = f * 3.01; depth.gain.setValueAtTime(f * 1.5 * e.v, e.t); depth.gain.setTargetAtTime(0, e.t, 0.16); m.connect(depth); depth.connect(o.frequency); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.15 * e.v, e.t + 0.003); g.gain.setTargetAtTime(0, e.t + 0.02, 0.42); o.connect(g); g.connect(out); for (const x of [o, m]) { x.start(e.t); x.stop(stop); } },
    leadsoft(e, out) { const stop = e.t + e.d + 0.6, f = filter("lowpass", 1500 + 2600 * e.v, 1), g = ctx.createGain(), v = ctx.createOscillator(), depth = gain(0); v.frequency.value = 5.2; depth.gain.setValueAtTime(0, e.t); depth.gain.linearRampToValueAtTime(9, e.t + Math.min(0.5, e.d)); v.connect(depth); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.13 * e.v, e.t + 0.03); g.gain.setTargetAtTime(0, e.t + e.d, 0.09); for (const [type, c] of [["sawtooth", -5], ["sawtooth", 6]]) { const o = osc(type, hz(e.n), c, e.t, stop, f, 0.5); depth.connect(o.detune); } v.start(e.t); v.stop(stop); f.connect(g); g.connect(out); },
    synthbass(e, out) { const stop = e.t + e.d + 0.3, f = filter("lowpass", 300, 3), g = ctx.createGain(); f.frequency.setValueAtTime(260 + 1500 * e.v, e.t); f.frequency.exponentialRampToValueAtTime(240, e.t + Math.min(0.3, e.d)); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.42 * e.v, e.t + 0.005); if (e.d > 1.5) g.gain.setTargetAtTime(0, e.t + 0.4, e.d * 0.25); else g.gain.setTargetAtTime(0, e.t + e.d * 0.9, 0.035); osc("sawtooth", hz(e.n), 0, e.t, stop, f, 0.55); osc("square", hz(e.n), 5, e.t, stop, f, 0.25); osc("sine", hz(e.n), 0, e.t, stop, g, 0.7); f.connect(g); g.connect(out); },
    sub(e, out) { const stop = e.t + e.d + (e.d > 1.2 ? 0.9 : 0.4), g = ctx.createGain(), n = e.n < 30 ? e.n + 12 : e.n; g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.5 * e.v, e.t + 0.012); if (e.d > 1.2) g.gain.setTargetAtTime(0, e.t + e.d * 0.3, e.d * 0.24); else g.gain.setTargetAtTime(0, e.t + e.d * 0.92, 0.06); osc("sine", hz(n), 0, e.t, stop, g); /* Một chút hài âm để loa nhỏ của iPad vẫn nghe ra. */ osc("triangle", hz(n) * 2, 0, e.t, stop, g, 0.16); g.connect(out); },
    organ(e, out) { const stop = e.t + e.d + 0.2, g = ctx.createGain(); g.gain.setValueAtTime(0, e.t); g.gain.linearRampToValueAtTime(0.1 * e.v, e.t + 0.005); g.gain.setTargetAtTime(0, e.t + Math.min(e.d, 0.32), 0.05); for (const [k, v] of [[1, 0.8], [2, 0.5], [3, 0.3], [4, 0.2]]) osc("sine", hz(e.n) * k, 0, e.t, stop, g, v); g.connect(out); }
  };
}
/* Phòng vang: nhiễu tắt dần, càng về sau càng tối. */
function hall(ctx, seconds, rand) {
  const n = Math.ceil(seconds * RATE), b = ctx.createBuffer(2, n, RATE), start = Math.round(0.014 * RATE);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = start; i < n; i++) { const p = (i - start) / (n - start), k = 0.55 - 0.47 * p; low += k * ((rand() * 2 - 1) - low); d[i] = low * Math.exp(-6.2 * p) * Math.min(1, (i - start) / 300); } }
  return b;
}
/* Độ to từng chặng theo kiểu diễn biến năng lượng, tính bằng dB so với cao trào. */
const ARC = { flat: { intro: -4, bodyA: -1.5, bodyB: -1, climax: 0, outro: -2.5 }, build: { intro: -10, bodyA: -4.5, bodyB: -2.2, climax: 0, outro: -4 }, climax: { intro: -11, bodyA: -6, bodyB: -4, climax: 0, outro: -5 }, film: { intro: -12, bodyA: -7, bodyB: -3.6, climax: 0, outro: -6 } };
function balance(buffer, song) {
  const x = [0, 1].map(c => buffer.getChannelData(c)), r = buffer.sampleRate, want = song.film && song.controls.arc !== "flat" ? ARC.film : ARC[song.controls.arc] || ARC.build, power = s => { let sum = 0, n = 0; const to = Math.min(x[0].length, Math.floor(Math.min(s.end, song.resolve + 0.4) * r)); for (let i = Math.floor(s.start * r); i < to; i += 3) { sum += x[0][i] ** 2 + x[1][i] ** 2; n++; } return 10 * Math.log10(sum / Math.max(1, n) + 1e-9); };
  const got = song.sections.map(power), peak = got[song.sections.findIndex(s => s.id === "climax")] ?? Math.max(...got), fix = song.sections.map((s, i) => clamp((want[s.id] - (got[i] - peak)) * 0.85, -8, 14));
  /* Đổi độ to trong một phần tư giây quanh ranh giới để không nghe bậc thang. */
  for (const [i, s] of song.sections.entries()) {
    const from = Math.floor(s.start * r), to = i === fix.length - 1 ? x[0].length : Math.floor(song.sections[i + 1].start * r), ramp = Math.min(0.25 * r, (to - from) / 2), next = fix[i + 1] ?? fix[i];
    for (let k = from; k < to; k += 32) { const left = to - k, g = 10 ** ((i < fix.length - 1 && left < ramp ? next + (fix[i] - next) * left / ramp : fix[i]) / 20); for (const c of x) for (let j = k; j < Math.min(k + 32, to); j++) c[j] *= g; }
  }
}
/* Cân dải tần: đo phổ rồi chỉnh nhẹ về dáng của một bản phối cân đối, chừa dải thoại khi làm nền. */
const EDGES = [25, 60, 150, 400, 1000, 2500, 6000, 15000], SHAPE = { bright: [-11, -5, -7, -8, -10.5, -14, -18], calm: [-14, -7.5, -4.5, -6.5, -11, -17, -24], film: [-13.5, -7.5, -5, -6.3, -9.3, -14, -20] };
export function spectrum(buffer, frames = 90) {
  const N = 4096, x = [0, 1].map(c => buffer.getChannelData(c)), out = new Float64Array(EDGES.length - 1), step = Math.max(1, Math.floor((buffer.length - N) / frames)), re = new Float64Array(N), im = new Float64Array(N);
  for (let at = 0; at + N <= buffer.length; at += step) {
    for (let i = 0; i < N; i++) { re[i] = (x[0][at + i] + x[1][at + i]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) { const f = k * buffer.sampleRate / N; let b = 0; while (b < out.length && f >= EDGES[b + 1]) b++; if (f >= EDGES[0] && b < out.length) out[b] += re[k] ** 2 + im[k] ** 2; }
  }
  const all = out.reduce((a, b) => a + b, 1e-12);
  return [...out].map(v => 10 * Math.log10(v / all + 1e-9));
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
async function tone(buffer, song) {
  const calm = song.film || song.bpm < 84 || song.sound.dusty || song.sound.verb > 0.38, now = spectrum(buffer), space = song.controls.space / 100, want = SHAPE[song.film ? "film" : calm ? "calm" : "bright"].map((v, i) => v - (i === 4 ? 5 : i === 3 ? 2 : 0) * Math.max(0, 1 - space * 1.8)), diff = want.map((v, i) => v - now[i]), centre = diff.slice(1, 5).reduce((a, b) => a + b, 0) / 4;
  const ctx = new OfflineAudioContext(2, buffer.length, buffer.sampleRate), src = ctx.createBufferSource();
  src.buffer = buffer;
  let node = src;
  [["lowshelf", 55, 0.7], ["peaking", 95, 0.8], ["peaking", 245, 0.8], ["peaking", 630, 0.8], ["peaking", 1600, 0.8], ["peaking", 3900, 0.8], ["highshelf", 7500, 0.7]].forEach(([type, freq, q], i) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = clamp((diff[i] - centre) * 0.8, -9, i > 4 ? 8 : 7); node.connect(f); node = f; });
  node.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}
/* Đưa về độ to mong muốn rồi chặn đỉnh mềm. */
export function master(buffer, target) {
  const chans = [0, 1].map(c => buffer.getChannelData(c)), n = buffer.length, win = Math.round(buffer.sampleRate * 0.4), powers = [];
  for (let i = 0; i + win <= n; i += win) { let s = 0; for (const x of chans) for (let k = i; k < i + win; k += 2) s += x[k] * x[k]; powers.push(s / win); }
  const top = Math.max(1e-9, ...powers), loud = powers.filter(p => p > top * 0.03), rms = Math.sqrt(loud.reduce((a, b) => a + b, 0) / Math.max(1, loud.length)), k = 10 ** (target / 20) / Math.max(1e-5, rms);
  for (const x of chans) for (let i = 0; i < n; i++) { const v = x[i] * k, a = Math.abs(v); x[i] = a < 0.7 ? v : Math.sign(v) * (0.7 + 0.24 * Math.tanh((a - 0.7) / 0.24)); }
}
/* Một lần gọi: soạn rồi thu. */
export async function makeSong(options, more) { const song = compose(options); return { song, buffer: await renderSong(song, more) }; }
