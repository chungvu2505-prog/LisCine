/* Áp LUT 3D và hiệu ứng hình bằng WebGL 2, dùng chung cho xem trước và xuất video. */
const VERT = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;precision highp sampler3D;
in vec2 uv;out vec4 o;uniform sampler2D image;uniform sampler3D lut;uniform float size,shift,grain,seed;uniform bool graded;
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
void main(){vec3 c=texture(image,uv).rgb;
if(shift>0.){vec2 d=(uv-.5)*shift;c=vec3(texture(image,uv+d).r,c.g,texture(image,uv-d).b);}
if(graded)c=texture(lut,c*(size-1.)/size+.5/size).rgb;
if(grain>0.)c+=(rnd(floor(gl_FragCoord.xy/1.5))-.5)*grain;
o=vec4(c,1.);}`;

export function createColorEngine() {
  const canvas = document.createElement("canvas"), view = { limit: 1920 };
  let gl = null, loc = null, current = null, failed = false, imageTex, lutTex;
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); gl = null; current = null; });
  canvas.addEventListener("webglcontextrestored", () => { failed = false; });
  function init() {
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    if (!gl || gl.isContextLost()) { failed = !gl; gl = null; return false; }
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { failed = true; gl = null; return false; }
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    loc = Object.fromEntries(["image", "lut", "size", "shift", "grain", "seed", "graded"].map(n => [n, gl.getUniformLocation(program, n)]));
    gl.uniform1i(loc.image, 0);
    gl.uniform1i(loc.lut, 1);
    const setup = (unit, target) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, p, gl.CLAMP_TO_EDGE); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(target, p, gl.LINEAR); return t; };
    imageTex = setup(0, gl.TEXTURE_2D);
    lutTex = setup(1, gl.TEXTURE_3D);
    return true;
  }
  /* lut: {data: Float32Array, size}. Trả về canvas đã xử lý, hoặc chính nguồn nếu máy không có WebGL 2. */
  function render(source, w, h, lut, fx = {}) {
    if (!lut && !fx.shift && !fx.grain) return source;
    if (failed || !gl && !init()) return source;
    const k = Math.min(1, view.limit / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, cw, ch);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, imageTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source); } catch { return source; }
    if (lut && lut !== current) {
      const n = lut.size, bytes = lut.bytes || (lut.bytes = new Uint8Array(n ** 3 * 4));
      if (!lut.ready) for (let i = 0, j = 0; i < lut.data.length; i += 3, j += 4) { bytes[j] = lut.data[i] * 255 + 0.5; bytes[j + 1] = lut.data[i + 1] * 255 + 0.5; bytes[j + 2] = lut.data[i + 2] * 255 + 0.5; bytes[j + 3] = 255; }
      lut.ready = true;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, lutTex);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.uniform1f(loc.size, n);
      current = lut;
    }
    gl.uniform1i(loc.graded, lut ? 1 : 0);
    gl.uniform1f(loc.shift, fx.shift || 0);
    gl.uniform1f(loc.grain, fx.grain || 0);
    gl.uniform1f(loc.seed, fx.seed || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }
  return { render, view, get supported() { return !failed && (!!gl || init()); } };
}
