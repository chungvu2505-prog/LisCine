/* Dựng vật 3D, chữ 3D và VFX bằng three.js ngay trên máy. Chỉ phụ thuộc thời gian, nên khung xem trước và khung xuất giống nhau. */
import { FIELDS, FIELD_FRAG, FIELD_VERT, PARTICLES, PARTICLE_FRAG, PARTICLE_VERT } from "./vfx.js";
import { placeAt } from "./track.js";
const FOV = 26, FAR = 1 / Math.tan(FOV / 2 * Math.PI / 180), clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), out3 = q => 1 - (1 - q) ** 3, back = q => { const c = 1.6; return 1 + (c + 1) * (q - 1) ** 3 + c * (q - 1) ** 2; };
const bounce = q => { const n = 7.5625, d = 2.75; return q < 1 / d ? n * q * q : q < 2 / d ? n * (q -= 1.5 / d) * q + 0.75 : q < 2.5 / d ? n * (q -= 2.25 / d) * q + 0.9375 : n * (q -= 2.625 / d) * q + 0.984375; };
/* Chuyển động tại giây u: lệch vị trí (theo cỡ vật), xoay, tỷ lệ. z âm là đang ở phía sau. */
export function moveAt(s, u, length) {
  const v = s.speed || 1, t = u * v, left = length - u, go = clamp(u / 0.55), end = clamp(left / 0.35), o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, k: Math.max(0.0001, back(go)) * out3(end), show: Math.min(1, u / 0.35, left / 0.35) }, m = s.motion || "still", text = s.type === "text";
  if (m === "spin") o.ry = t * 1.5;
  else if (m === "float") { o.y = Math.sin(t * 1.7) * 0.06; o.ry = Math.sin(t * 1.1) * (text ? 0.26 : 0.5); o.rx = Math.sin(t * 0.8) * 0.07; }
  else if (m === "orbit") { const a = t * 1.6; o.x = Math.cos(a) * 1.5; o.z = Math.sin(a) * 1.5; o.y = Math.sin(a * 0.5) * 0.18; o.ry = t * 1.4; }
  else if (m === "rise") { const q = out3(clamp(t / 1.5)); o.y = -(1 - q) * 3 + Math.sin(t * 1.6) * 0.04 * q; o.ry = text ? (1 - q) * 1.2 + Math.sin(t * 1.1) * 0.16 * q : t * 0.9; o.k = out3(end); }
  else if (m === "drop") { const q = bounce(clamp(t / 1.1)); o.y = (1 - q) * 3.4; o.rz = (1 - q) * 0.5; o.ry = text ? 0 : t * 0.5; o.k = out3(end); }
  else if (m === "zoom") { const q = out3(clamp(t / 0.9)); o.k = (0.02 + q * 0.98) * (1 + 0.04 * Math.min(4, u)) * out3(end); o.ry = (1 - q) * -2.4 + Math.sin(t) * 0.12 * q; }
  else if (m === "bounce") { const a = Math.abs(Math.sin(t * 3)); o.y = a * 0.4; o.k *= 1 + 0.05 * a; o.ry = Math.sin(t * 1.5) * 0.3; }
  return o;
}
/* Vật bay quanh người: nửa vòng sau thì khuất sau người. */
export const wraps = s => s.type === "object" && s.shape === "bracelet" && s.motion === "orbit" && !!s.track && s.anchor !== "hand";
export const isBehind = (s, u, length) => wraps(s) ? false : s.type !== "vfx" && s.motion === "orbit" && s.track ? moveAt(s, u, length).z < 0 : !!s.behind;
export const needsPerson = s => !!s.behind || s.fx === "aura" || s.motion === "orbit" && !!s.track;

export function createStage({ getFile, onReady = () => {} }) {
  let T = null, gl = null, scene, camera, key, fill, sky, box = null, failed = "", loading = null;
  const made = new Map(), fonts = new Map(), waits = new Set();
  async function open() {
    if (T) return true;
    if (failed) return false;
    loading ||= (async () => {
      try {
        T = await import("../vendor/three.min.js");
        gl = new T.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
        gl.setPixelRatio(1);
        gl.toneMapping = T.ACESFilmicToneMapping;
        gl.setClearColor(0, 0);
        scene = new T.Scene();
        const maker = new T.PMREMGenerator(gl);
        sky = maker.fromScene(new T.RoomEnvironment(), 0.03).texture;
        scene.environment = sky;
        camera = new T.PerspectiveCamera(FOV, 1, 0.1, 60);
        camera.position.z = FAR;
        key = new T.DirectionalLight(0xffffff, 2.4);
        fill = new T.DirectionalLight(0xbfd4ff, 0.7);
        fill.position.set(-2, -0.6, 1.5);
        scene.add(key, fill);
        gl.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); });
      } catch (e) { failed = e.message; T = null; console.warn("Không bật được 3D:", e.message); }
      loading = null;
      return !!T;
    })();
    return loading;
  }
  /* ---------- Chất liệu ---------- */
  const COLOR = { gold: "#ffc24a", silver: "#e6eaf2", rosegold: "#f0a58c", chrome: "#c9d2de", glass: "#e8f6ff", wood: "#5c3216", jade: "#2fae73", pearl: "#f7efe6", neon: "#39d5ff", stone: "#a9a49b", plastic: "#ff5470" };
  function woodMap() {
    const c = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }), x = c.getContext("2d"), im = x.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const w = Math.sin(j / 256 * 6.283 * 3 + 0.9 * Math.sin(i / 256 * 6.283 * 2) + 0.5 * Math.sin(j / 256 * 6.283 * 7)), g = 0.5 + 0.5 * Math.sin((w * 1.4 + j / 256 * 6.283) * 3), f = 0.72 + 0.28 * g, k = (j * 256 + i) * 4; im.data[k] = 255 * f; im.data[k + 1] = 245 * f; im.data[k + 2] = 232 * f; im.data[k + 3] = 255; }
    x.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = 1000; return t;
  }
  let grain = null;
  function matter(kind, color, more = {}) {
    const c = new T.Color(color || COLOR[kind] || "#dddddd"), M = o => new T.MeshPhysicalMaterial({ color: c, envMapIntensity: 0.62, ...o, ...more });
    if (["gold", "silver", "rosegold", "chrome"].includes(kind)) return M({ metalness: 1, roughness: { gold: 0.2, silver: 0.18, rosegold: 0.22, chrome: 0.05 }[kind], envMapIntensity: 1.6 });
    if (kind === "glass") return M({ metalness: 0, roughness: 0.02, transparent: true, opacity: 0.42, clearcoat: 1, envMapIntensity: 2.4, side: T.DoubleSide, iridescence: 0.5 });
    if (kind === "wood") return M({ map: grain ||= woodMap(), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3 });
    if (kind === "jade") return M({ roughness: 0.16, clearcoat: 1, sheen: 0.6, sheenColor: new T.Color("#aef5cf"), emissive: c.clone().multiplyScalar(0.12) });
    if (kind === "pearl") return M({ roughness: 0.22, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.6, sheen: 0.5 });
    if (kind === "neon") return new T.MeshBasicMaterial({ color: c.clone().lerp(new T.Color("#ffffff"), 0.45), toneMapped: false });
    if (kind === "stone") return M({ roughness: 0.85, envMapIntensity: 0.7 });
    return M({ roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  }
  /* ---------- Hình khối ---------- */
  const mesh = (g, m, f = () => {}) => { const x = new T.Mesh(g, m); f(x); return x; }, group = (...l) => { const g = new T.Group(); g.add(...l); return g; };
  const gemShape = (r = 0.5, sides = 10) => { const top = 0.28, girdle = 0.06, g = new T.LatheGeometry([[0.0001, -0.62], [r, -girdle / 2], [r, girdle / 2], [r * 0.58, top], [0.0001, top]].map(([x, y]) => new T.Vector2(x, y)), sides).toNonIndexed(); g.computeVertexNormals(); return g; };
  const gemMatter = color => new T.MeshPhysicalMaterial({ color: color || "#eaf6ff", metalness: 1, roughness: 0.02, flatShading: true, envMapIntensity: 2.1, iridescence: 0.7, iridescenceIOR: 1.7 });
  const flat = (shape, depth, bevel = 0.05) => { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 5, curveSegments: 24 }); g.center(); return g; };
  function heartShape() { const s = new T.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.16, -0.32, -0.56, -0.08, -0.56, 0.2); s.bezierCurveTo(-0.56, 0.44, -0.38, 0.52, -0.26, 0.52); s.bezierCurveTo(-0.12, 0.52, -0.03, 0.42, 0, 0.32); s.bezierCurveTo(0.03, 0.42, 0.12, 0.52, 0.26, 0.52); s.bezierCurveTo(0.38, 0.52, 0.56, 0.44, 0.56, 0.2); s.bezierCurveTo(0.56, -0.08, 0.16, -0.32, 0, -0.5); return s; }
  function starShape(n = 5, r = 0.55, k = 0.46) { const s = new T.Shape(); for (let i = 0; i < n * 2; i++) { const a = Math.PI / 2 + i * Math.PI / n, d = i % 2 ? r * k : r; s[i ? "lineTo" : "moveTo"](Math.cos(a) * d, Math.sin(a) * d); } s.closePath(); return s; }
  const SHAPE = {
    ring(s) { const m = matter(s.material, s.color); const g = group(mesh(new T.TorusGeometry(0.4, 0.055, 24, 96), m), mesh(gemShape(0.15, 10), gemMatter(), x => { x.position.y = 0.56; x.scale.set(1.15, 0.3, 1.15); })); for (let i = 0; i < 4; i++) g.add(mesh(new T.CylinderGeometry(0.012, 0.016, 0.15, 8), m, x => { const a = i * Math.PI / 2 + Math.PI / 4; x.position.set(Math.cos(a) * 0.115, 0.5, Math.sin(a) * 0.115); })); g.rotation.x = 0.28; return g; },
    bracelet(s) { const n = 18, R = 0.42, r = Math.PI * R / n * 0.985, m = matter(s.material, s.color), g = new T.Group(), ball = new T.SphereGeometry(r, 32, 24), gold = matter("gold"); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, special = i % 6 === 0 && s.material !== "gold"; g.add(mesh(ball, special ? gold : m, x => { x.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); x.rotation.set(i * 1.7, i * 2.3, i); if (special) x.scale.setScalar(0.86); })); } const tilt = group(g); g.rotation.x = 0.62; return tilt; },
    gem: s => mesh(gemShape(0.5, 12), s.material === "glass" || !s.material ? gemMatter(s.color) : matter(s.material, s.color, { flatShading: true })),
    heart: s => mesh(flat(heartShape(), 0.2, 0.09), matter(s.material, s.color)), star: s => mesh(flat(starShape(), 0.14, 0.06), matter(s.material, s.color)),
    coin(s) { const m = matter(s.material, s.color); const g = group(mesh(new T.CylinderGeometry(0.5, 0.5, 0.07, 72), m), mesh(new T.TorusGeometry(0.47, 0.035, 12, 72), m, x => { x.rotation.x = Math.PI / 2; x.position.y = 0.035; }), mesh(new T.TorusGeometry(0.47, 0.035, 12, 72), m, x => { x.rotation.x = Math.PI / 2; x.position.y = -0.035; }), ...[1, -1].map(k => mesh(flat(starShape(5, 0.27), 0.02, 0.012), m, x => { x.rotation.x = -Math.PI / 2 * k; x.position.y = 0.045 * k; }))); g.rotation.x = Math.PI / 2; return group(g); },
    crown(s) { const m = matter(s.material, s.color), g = new T.Group(), n = 8, wall = new T.LatheGeometry([[0.44, -0.2], [0.47, -0.18], [0.47, -0.06], [0.44, -0.04]].map(([x, y]) => new T.Vector2(x, y)), 72); g.add(mesh(wall, m, x => { x.material.side = T.DoubleSide; })); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, big = i % 2 === 0, h = big ? 0.42 : 0.3, x0 = Math.cos(a) * 0.455, z0 = Math.sin(a) * 0.455; g.add(mesh(new T.ConeGeometry(0.13, h, 4), m, x => { x.position.set(x0, -0.05 + h / 2, z0); x.scale.z = 0.35; x.rotation.y = -a + Math.PI / 2; }), mesh(new T.SphereGeometry(big ? 0.05 : 0.036, 20, 16), big ? matter("plastic", "#e0244e") : matter("pearl"), x => x.position.set(x0 * 1.02, -0.03 + h, z0 * 1.02)), mesh(new T.OctahedronGeometry(0.045, 0), gemMatter(big ? "#59b6ff" : "#ffffff"), x => x.position.set(Math.cos(a) * 0.485, -0.12, Math.sin(a) * 0.485))); } g.rotation.x = 0.2; return group(g); },
    gift(s) { const m = matter(s.material, s.color), gold = matter("gold"), g = group(mesh(new T.RoundedBoxGeometry(0.72, 0.56, 0.72, 4, 0.03), m, x => { x.position.y = -0.14; }), mesh(new T.RoundedBoxGeometry(0.8, 0.15, 0.8, 4, 0.03), m, x => { x.position.y = 0.2; })); for (const k of [0, 1]) g.add(mesh(new T.BoxGeometry(k ? 0.82 : 0.13, 0.72, k ? 0.13 : 0.82), gold, x => { x.position.y = -0.07; })); for (const k of [-1, 1]) g.add(mesh(new T.TorusGeometry(0.13, 0.032, 14, 40), gold, x => { x.position.set(k * 0.12, 0.38, 0); x.rotation.z = k * 0.6; x.scale.set(1.15, 0.8, 1.6); })); g.rotation.x = 0.3; return group(g); },
    arrow(s) { const a = new T.Shape(); [[-0.5, -0.13], [0.06, -0.13], [0.06, -0.34], [0.5, 0], [0.06, 0.34], [0.06, 0.13], [-0.5, 0.13]].forEach(([x, y], i) => a[i ? "lineTo" : "moveTo"](x, y)); a.closePath(); return group(mesh(flat(a, 0.12, 0.05), matter(s.material, s.color))); },
    balloon(s) { const m = matter(s.material, s.color), curve = new T.CatmullRomCurve3([[0, -0.34, 0], [0.05, -0.55, 0], [-0.04, -0.78, 0.02], [0.03, -1, 0]].map(p => new T.Vector3(...p))); return group(mesh(new T.SphereGeometry(0.38, 48, 36), m, x => { x.scale.set(0.92, 1.12, 0.92); x.position.y = 0.1; }), mesh(new T.ConeGeometry(0.05, 0.07, 20), m, x => { x.position.y = -0.345; }), mesh(new T.TubeGeometry(curve, 30, 0.006, 6), matter("silver"))); },
    lotus(s) { const g = new T.Group(), leaf = new T.SphereGeometry(0.5, 24, 18); for (const [n, r, tilt, k, c] of [[9, 0.26, 1.02, 0.62, 0], [8, 0.17, 0.62, 0.62, 0.18], [6, 0.08, 0.28, 0.56, 0.36]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + c * 3, holder = new T.Group(); holder.rotation.y = a; holder.add(mesh(leaf, matter(s.material, s.color ? "#" + new T.Color(s.color).lerp(new T.Color("#ffffff"), c).getHexString() : null, { side: T.DoubleSide }), x => { x.scale.set(0.34 * k, k, 0.1 * k); x.position.set(0, Math.cos(tilt) * k * 0.42, r + Math.sin(tilt) * k * 0.4); x.rotation.x = tilt; })); g.add(holder); } g.add(mesh(new T.CylinderGeometry(0.1, 0.06, 0.12, 24), matter("plastic", "#f2c53d"), x => { x.position.y = 0.12; })); const o = group(g); g.rotation.x = 0.5; g.position.y = -0.2; return o; },
    planet(s) { const g = group(mesh(new T.SphereGeometry(0.34, 48, 36), matter(s.material, s.color)), mesh(new T.TorusGeometry(0.54, 0.05, 4, 96), matter("gold", s.color, { transparent: true, opacity: 0.8, roughness: 0.5 }), x => { x.rotation.x = Math.PI / 2; x.scale.z = 0.12; })); g.rotation.set(0.4, 0, 0.32); return group(g); },
    sphere: s => mesh(new T.SphereGeometry(0.5, 64, 48), matter(s.material, s.color)), cube: s => { const g = group(mesh(new T.RoundedBoxGeometry(0.72, 0.72, 0.72, 6, 0.06), matter(s.material, s.color))); g.children[0].rotation.set(0.45, 0.5, 0); return group(g); },
    made(s) { const g = new T.Group(), G = { sphere: () => new T.SphereGeometry(0.5, 32, 24), box: () => new T.RoundedBoxGeometry(1, 1, 1, 3, 0.06), cone: () => new T.ConeGeometry(0.5, 1, 32), cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 36), torus: () => new T.TorusGeometry(0.4, 0.1, 18, 56), capsule: () => new T.SphereGeometry(0.5, 32, 24) }, D = Math.PI / 180, mats = new Map(), geos = new Map(); for (const p of s.parts) { const mk = (s.material || p.m || "plastic") + (s.color || p.c); if (!mats.has(mk)) mats.set(mk, matter(s.material || p.m || "plastic", s.color || (s.material ? null : p.c))); if (!geos.has(p.s)) geos.set(p.s, G[p.s]()); g.add(mesh(geos.get(p.s), mats.get(mk), x => { x.position.set(...p.p); x.rotation.set(...p.r.map(v => v * D)); x.scale.set(...p.k); })); } return g; }
  };
  /* ---------- Chữ ---------- */
  const fontFile = async name => { if (!fonts.has(name)) fonts.set(name, await (await fetch(new URL(`../assets/type3d/${name}.json`, import.meta.url))).json()); return fonts.get(name); };
  function glyph(d) {
    const p = new T.ShapePath(), tok = d.match(/[MLHVQCZ]|-?\d+(?:\.\d+)?/g) || [];
    let i = 0, cmd = "", x = 0, y = 0;
    const num = () => Number(tok[i++]);
    while (i < tok.length) {
      if (/[A-Z]/.test(tok[i])) cmd = tok[i++];
      if (cmd === "Z") { p.currentPath?.closePath?.(); continue; }
      if (cmd === "M") { x = num(); y = num(); p.moveTo(x, y); cmd = "L"; } else if (cmd === "L") { x = num(); y = num(); p.lineTo(x, y); } else if (cmd === "H") { x = num(); p.lineTo(x, y); } else if (cmd === "V") { y = num(); p.lineTo(x, y); }
      else if (cmd === "Q") { const a = num(), b = num(); x = num(); y = num(); p.quadraticCurveTo(a, b, x, y); } else if (cmd === "C") { const a = num(), b = num(), c = num(), e = num(); x = num(); y = num(); p.bezierCurveTo(a, b, c, e, x, y); } else i++;
    }
    return p.toShapes(true);
  }
  function words(s, font) {
    const text = s.text.normalize("NFC"), most = Math.max(9, Math.ceil(Math.sqrt(text.length) * 3.6)), rows = [];
    for (const w of text.split(/\s+/)) { const l = rows.at(-1); if (l !== undefined && (l + " " + w).length <= most) rows[rows.length - 1] = l + " " + w; else rows.push(w); }
    const metal = ["gold", "silver", "rosegold", "chrome"].includes(s.material), g = new T.Group(), m = matter(s.material, s.color, metal ? { envMapIntensity: 2.6, roughness: 0.26 } : {}), side = ["gold", "silver", "rosegold", "chrome", "neon", "glass"].includes(s.material) ? m : matter(s.material, "#" + new T.Color(s.color || COLOR[s.material] || "#dddddd").multiplyScalar(0.55).getHexString()), unit = 1 / font.cap, gap = 1.62, wide = l => [...l].reduce((n, c) => n + (font.glyphs[c]?.[0] ?? font.em * 0.3), 0) * unit;
    rows.forEach((row, j) => { let x = -wide(row) / 2; for (const ch of row) { const q = font.glyphs[ch] || font.glyphs[ch.normalize("NFD")[0]]; if (!q) { x += font.em * 0.3 * unit; continue; } if (q[1]) { const geo = new T.ExtrudeGeometry(glyph(q[1]), { depth: font.cap * 0.26, bevelEnabled: true, bevelThickness: font.cap * 0.035, bevelSize: font.cap * 0.02, bevelSegments: 3, curveSegments: 7 }); g.add(mesh(geo, [m, side], o => { o.scale.setScalar(unit); o.position.set(x, ((rows.length - 1) / 2 - j) * gap - 0.5, -0.13); })); } x += q[0] * unit; } });
    g.userData.wide = Math.max(...rows.map(wide)); g.userData.tall = rows.length * gap - 0.4;
    return g;
  }
  async function cardOf(s) {
    const f = getFile(s.fileId), im = new Image();
    im.src = URL.createObjectURL(f.blob);
    await im.decode();
    const k = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), c = Object.assign(document.createElement("canvas"), { width: Math.max(2, im.naturalWidth * k | 0), height: Math.max(2, im.naturalHeight * k | 0) }), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(im.src);
    const d = x.getImageData(0, 0, c.width, c.height).data; let holes = 0; for (let i = 3; i < d.length; i += 64) if (d[i] < 128) holes++;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const h = Math.min(1, c.height / c.width), w = h * c.width / c.height, g = new T.Group();
    /* Ảnh nền trong suốt (logo): xếp nhiều lớp mỏng để có độ dày theo đúng viền hình. */
    if (holes / (d.length / 64) > 0.03) { const plane = new T.PlaneGeometry(w, h), dark = new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, color: "#8a8a8a", side: T.DoubleSide, roughness: 0.5 }), lit = new T.MeshPhysicalMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.3, clearcoat: 0.6 }); for (let i = 0; i <= 14; i++) g.add(mesh(plane, i === 0 || i === 14 ? lit : dark, o => { o.position.z = (i / 14 - 0.5) * 0.1; })); }
    else { g.add(mesh(new T.RoundedBoxGeometry(w + 0.04, h + 0.04, 0.05, 4, 0.02), matter("plastic", "#f4f4f4"))); for (const k of [1, -1]) g.add(mesh(new T.PlaneGeometry(w, h), new T.MeshPhysicalMaterial({ map: t, roughness: 0.35, clearcoat: 0.5 }), o => { o.position.z = 0.0265 * k; o.rotation.y = k < 0 ? Math.PI : 0; })); }
    return g;
  }
  async function glbOf(s) {
    const f = getFile(s.fileId), data = await new T.GLTFLoader().parseAsync(await f.blob.arrayBuffer(), "").catch(e => { throw new Error(/draco|meshopt|ktx|basis/i.test(e.message) ? "File 3D này dùng kiểu nén chưa đọc được. Hãy xuất lại .glb không nén." : "Không đọc được file 3D: " + e.message); });
    const g = data.scene;
    if (data.animations?.length) { const mixer = new T.AnimationMixer(g); for (const a of data.animations.slice(0, 1)) mixer.clipAction(a).play(); g.userData.mixer = mixer; g.userData.loop = data.animations[0].duration || 1; }
    return g;
  }
  function centre(g) {
    g.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(g), size = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()), k = 1 / Math.max(size.x, size.y, size.z * 0.8, 1e-4), inner = new T.Group();
    g.position.sub(c);
    inner.add(g);
    inner.scale.setScalar(k);
    const o = new T.Group(); o.add(inner); o.userData = { ...g.userData, low: -size.y * k / 2 };
    return o;
  }
  /* ---------- Hạt và trường sáng ---------- */
  const mode = add => ({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: add ? T.AdditiveBlending : T.NormalBlending });
  const uni = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), rgb = c => { const n = parseInt(c.slice(1), 16); return new T.Vector3(n >> 16 & 255, n >> 8 & 255, n & 255).multiplyScalar(1 / 255); };
  function dots(s) {
    const p = PARTICLES[s.fx], n = Math.round(p.n * 1.7), g = new T.InstancedBufferGeometry(), r = new Float32Array(n * 4);
    g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    let q = 7 + (s.seed || 1) * 131; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { r[i * 4] = rnd(); r[i * 4 + 1] = rnd(); r[i * 4 + 2] = rnd(); r[i * 4 + 3] = (i + 0.5) / n; }
    g.setAttribute("rnd", new T.InstancedBufferAttribute(r, 4));
    g.instanceCount = n;
    const party = !p.c[0] && !s.color, c0 = s.color || p.c[0] || "#ffffff", c1 = s.color ? "#" + new T.Color(s.color).lerp(new T.Color("#ffffff"), p.look === 0 || p.look === 2 ? 0.25 : 0).getHexString() : p.c[1] || "#ffffff";
    return mesh(g, new T.ShaderMaterial({ vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, uniforms: uni({ time: 0, life: p.life, aspect: 1, grav: p.grav, turb: p.turb, s0: p.s0, s1: p.s1, look: p.look, spin: p.spin || 0, stretch: p.stretch || 0, amount: 0.6, seed: s.seed || 1, blink: p.blink || 0, dim: p.dim || 0, full: 0, fall: p.fall ? 1 : 0, rise: p.rise ? 1 : 0, size: 0.5, env: 1, add: p.add ? 1 : 0, box: new T.Vector2(...p.box), vel: new T.Vector2(...p.vel), at: new T.Vector2(), spread: p.spread, c0: party ? new T.Vector3(-1, 1, 1) : rgb(c0), c1: rgb(c1) }), ...mode(p.add) }), x => { x.frustumCulled = false; });
  }
  function field(s) { const f = FIELDS[s.fx]; return mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: FIELD_VERT, fragmentShader: FIELD_FRAG, uniforms: uni({ mode: f.id, time: 0, aspect: 1, size: 0.5, amount: 0.6, seed: s.seed || 1, phase: 0, env: 1, at: new T.Vector2(), tint: rgb(s.color || f.c) }), ...mode(f.add) }), x => { x.frustumCulled = false; }); }
  let shade = null;
  const shadow = () => { if (!shade) { const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(0,0,0,.62)"); g.addColorStop(0.5, "rgba(0,0,0,.26)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); shade = new T.CanvasTexture(c); } return mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false })); };
  const still = s => JSON.stringify([s.type, s.shape, s.text, s.font, s.material, s.color, s.fx, s.seed, s.fileId, s.parts?.length, s.label]);
  function free(o) { o.traverse(x => { x.geometry?.dispose(); for (const m of [x.material].flat()) if (m) { if (m.map && m.map !== grain && m.map !== shade) m.map.dispose(); m.dispose(); } }); }
  /* Dựng sẵn khối cho một mục; trả về lời hứa, lỗi thì ném ra câu tiếng Việt. */
  async function build(s, id) {
    if (!await open()) throw new Error("Máy này không bật được đồ họa 3D.");
    const mark = still(s), had = made.get(id);
    if (had?.mark === mark) return had;
    let o;
    if (s.type === "vfx") o = PARTICLES[s.fx] ? dots(s) : FIELDS[s.fx] ? field(s) : new T.Group();
    else if (s.type === "text") o = words(s, await fontFile(["dam", "sang", "mem"].includes(s.font) ? s.font : "dam"));
    else o = centre(s.shape === "glb" ? await glbOf(s) : s.shape === "card" ? await cardOf(s) : group((SHAPE[s.shape] || SHAPE.sphere)(s)));
    if (had) { scene.remove(had.o); free(had.o); }
    const entry = { mark, o, used: performance.now(), shadow: s.type === "object" ? shadow() : null };
    o.visible = false; scene.add(o); if (entry.shadow) { entry.shadow.visible = false; scene.add(entry.shadow); }
    made.set(id, entry);
    if (made.size > 40) for (const [k, v] of [...made].sort((a, b) => a[1].used - b[1].used).slice(0, made.size - 40)) { scene.remove(v.o); free(v.o); if (v.shadow) { scene.remove(v.shadow); v.shadow.geometry.dispose(); v.shadow.material.dispose(); } made.delete(k); }
    return entry;
  }
  function want(c) {
    const e = made.get(c.id);
    if (e?.mark === still(c.scene)) { e.used = performance.now(); return e; }
    const tag = c.id + still(c.scene);
    if (!waits.has(tag)) { waits.add(tag); build(c.scene, c.id).then(() => { waits.delete(tag); onReady(); }, e => { c.broken = e.message; console.warn(e.message); }); }
    return e || null;
  }
  const spot = (x, y, a) => [(x * 2 - 1) * a, 1 - y * 2];
  /* Vẽ một nhóm đoạn cùng kiểu hòa trộn. Trả về canvas WebGL, hoặc null khi chưa có gì. */
  function draw(clips, t, W, H, half = 0) {
    if (!T) { open().then(ok => ok && onReady()); return null; }
    if (gl.domElement.width !== W || gl.domElement.height !== H) gl.setSize(W, H, false);
    const a = W / H, base = Math.min(1, a) * 2, live = [];
    let cutAt = 0;
    camera.aspect = a;
    camera.updateProjectionMatrix();
    for (const c of clips) {
      const e = want(c), s = c.scene, u = t - c.start;
      if (!e) continue;
      const at = placeAt(s, u + (s.t0 || 0)), m = moveAt(s, u, c.duration), [px, py] = spot(at.x, at.y, a), o = e.o, near = at.near;
      if (s.type === "vfx") {
        const q = o.material?.uniforms;
        if (!q) continue;
        const k = near ? s.size * near * (s.anchor === "body" ? 1.15 : s.anchor === "head" ? 2.3 : ["smoke", "fire"].includes(s.fx) ? 2 : 3) : s.size * (s.anchor === "full" ? 1.5 : 1) * (0.55 + 0.45 * base / 2) * (s.behind && ["fire", "smoke"].includes(s.fx) ? 1.7 : 1);
        q.time.value = (u + (s.t0 || 0)) * s.speed + (s.seed || 1) * 3.7; q.aspect.value = a; q.amount.value = q.box ? 0.12 + 0.88 * s.amount : s.amount * (near && s.fx === "smoke" ? 0.75 : 1); q.size.value = k; q.env.value = clamp(m.show); q.at.value.set(px, py);
        if (q.phase) q.phase.value = u * s.speed / 1.5;
        if (q.box) q.full.value = PARTICLES[s.fx].full && !near && (s.anchor === "full" || PARTICLES[s.fx].fall || PARTICLES[s.fx].rise) || s.anchor === "full" ? 1 : 0;
      } else {
        let k;
        if (s.type === "text") k = Math.min(Math.min(0.92, 0.3 + s.size * 0.85) * 2 * a / o.userData.wide, 1.1 * s.size * 2 / o.userData.tall * 0.9);
        else k = near ? s.size / 0.22 * near * 2 * (s.shape === "crown" ? 0.78 : s.anchor === "body" ? 0.12 : 0.8) : s.size * base;
        /* Chuỗi hạt quanh người: cả vòng ôm lấy người và tự xoay, nửa sau khuất sau lưng. */
        const hug = wraps(s);
        if (hug) { k = near * (s.anchor === "body" ? 0.86 : 2.6) * (0.6 + s.size); Object.assign(m, { x: 0, z: 0, y: Math.sin(u * 1.3) * 0.04, ry: u * s.speed * 0.9, rx: 0.12 }); }
        cutAt = hug && half ? half : cutAt;
        const far = s.motion === "orbit" ? near ? near * (s.anchor === "body" ? 0.42 : 1.7) : base * 0.42 : k, lift = s.shape === "crown" && s.anchor === "head" ? k * 0.12 : 0;
        o.position.set(px + m.x * far, py + m.y * (s.motion === "orbit" ? far : Math.min(k, 0.6)) + lift, m.z * far * 0.45);
        o.rotation.set(m.rx + (s.rx || 0), m.ry + (s.ry || 0), m.rz + (s.rz || 0) - (at.tilt || 0));
        o.scale.setScalar(k * m.k);
        if (o.userData.mixer) o.userData.mixer.setTime(u * s.speed % o.userData.loop);
        if (e.shadow && s.shadow !== false && s.anchor === "bottom" && !s.track) { const lowest = py + o.userData.low * k; e.shadow.visible = true; e.shadow.position.set(o.position.x, lowest - k * 0.03, -k * 0.2); e.shadow.scale.set(k * 1.25, k * 0.26, 1); e.shadow.material.opacity = clamp(1 - m.y * 1.4) * clamp(m.k); live.push(e.shadow); }
      }
      o.visible = true;
      live.push(o);
    }
    if (!live.length) return null;
    /* Ánh sáng theo cảnh: hướng sáng, màu và độ sáng đo từ khung hình bên dưới. */
    const L = clips.find(c => c.scene.light)?.scene.light || { x: 0.4, y: 0.7, level: 0.5, color: "#ffffff" };
    key.position.set(L.x * 3, Math.max(0.6, L.y * 3), 2.6);
    key.color.set(L.color); key.intensity = 1.2 + L.level * 2.4; fill.intensity = 0.3 + L.level * 0.8;
    scene.environmentIntensity = 0.55 + L.level * 0.75;
    gl.clippingPlanes = cutAt ? [new T.Plane(new T.Vector3(0, 0, cutAt), 0)] : [];
    gl.render(scene, camera);
    for (const o of live) o.visible = false;
    return gl.domElement;
  }
  return { open, build, draw, forget(id) { const e = made.get(id); if (e) { scene.remove(e.o); free(e.o); if (e.shadow) scene.remove(e.shadow); made.delete(id); } }, get problem() { return failed; } };
}
/* Đo ánh sáng của khung: bên nào sáng hơn, ám màu gì. */
export function lightOf(canvas) {
  const c = Object.assign(document.createElement("canvas"), { width: 12, height: 12 }), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(canvas, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data, s = [0, 0, 0]; let gx = 0, gy = 0, all = 0;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const k = (j * 12 + i) * 4, y = (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255; all += y; gx += y * (i - 5.5); gy += y * (5.5 - j); for (let n = 0; n < 3; n++) s[n] += d[k + n] * (0.2 + y); }
  const top = Math.max(1, ...s), len = Math.max(1e-6, all);
  return { x: clamp(gx / len * 1.6, -1, 1), y: clamp(0.5 + gy / len * 1.2, 0.1, 1), level: Math.round(clamp(all / 144 * 1.5) * 100) / 100, color: "#" + s.map(v => Math.round(255 * (0.55 + 0.45 * v / top)).toString(16).padStart(2, "0")).join("") };
}
