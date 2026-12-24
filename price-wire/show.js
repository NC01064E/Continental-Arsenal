// The showroom: turns the side views from draw.js into solid 3D models and shows them in a neon corridor.
// Every shape starts as the same drawing the page already has. Its outline is measured, given a thickness that suits the
// part (round for a barrel, flat with soft edges for a receiver, thin for a blade), and lit. Nothing here knows how a gun
// works or is made: the solids are blank inside, the far side copies the near one, and they exist only on screen.
//
// Units are the drawings' own: hundredths of an inch, y down. The page works without this file (it shows the drawings).
(function (root) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);

  /* ---------- thickness ---------- */
  /** Half the thickness of each kind of part, how it is rounded, and how. turn: round like a pipe. */
  const TURN = { Barrel: 2, Suppressor: 2, 'Suppressor adapter': 2, 'Muzzle device': 2, 'Gas tube': 2, Buffer: 2, 'Buffer spring': 2, 'Bolt carrier': 2, 'Threaded barrel': 2, 'Magazine tube': 2, Handguard: 3.4 };
  const HALF = { Handguard: 74, 'Upper receiver': 50, Upper: 50, 'Lower receiver': 48, Lower: 48, Stock: 72, 'Stock or brace': 70, 'Recoil pad': 78, Grip: 56, Magazine: 43, Trigger: 16, 'Charging handle': 46, 'Gas block': 46, Bipod: 34, Sling: 48, Optic: 85, Scope: 110, 'Red dot': 62, 'Weapon light': 55, Chassis: 95, Action: 68, Bolt: 40, 'Shell carrier': 30 };
  const WHOLE = { pistol: 58, rifle: 66, tactical: 66, shotgun: 66 };

  /** All the shape work, in one function that needs nothing from outside, so the same code can run in the background. */
  function geometry() {
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
    /** For every pixel inside the outline, how far it is to the outside (and the other way round). Exact, in two passes. */
    function distance(mask, w, h) {
      const INF = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n), g = new Float64Array(n);
      for (let i = 0; i < f.length; i++) f[i] = mask[i] ? INF : 0;
      const line = (len, get, set) => {
        for (let i = 0; i < len; i++) g[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
        for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
        k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + g[v[k]]; } for (let q = 0; q < len; q++) set(q, d[q]);
      };
      for (let x = 0; x < w; x++) line(h, y => f[y * w + x], (y, a) => { f[y * w + x] = a; });
      for (let y = 0; y < h; y++) line(w, x => f[y * w + x], (x, a) => { f[y * w + x] = a; });
      const out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(f[i]); return out;
    }
    /** How wide the shape is around each pixel: the radius of the biggest circle that covers it. Worked out coarsely, which is plenty. */
    function girth(D, w, h, q = Math.max(1, Math.round(Math.max(w, h) / 260))) {
      const cw = Math.ceil(w / q), ch = Math.ceil(h / q), c = new Float32Array(cw * ch), out = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let m = 0; for (let j = y * q; j < Math.min(h, y * q + q); j++) for (let i = x * q; i < Math.min(w, x * q + q); i++) m = Math.max(m, D[j * w + i]); c[y * cw + x] = m / q; }
      const spine = []; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = c[y * cw + x]; if (v <= 0) continue; let top = true; for (let j = -1; j < 2 && top; j++) for (let i = -1; i < 2; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < cw && b < ch && c[b * cw + a] > v + .72) { top = false; break; } } if (top) spine.push([v, x, y]); }
      spine.sort((a, b) => a[0] - b[0]);
      for (const [r, x, y] of spine) { const n = Math.ceil(r); for (let j = Math.max(0, y - n); j <= Math.min(ch - 1, y + n); j++) for (let i = Math.max(0, x - n); i <= Math.min(cw - 1, x + n); i++) if ((i - x) ** 2 + (j - y) ** 2 <= (r + .5) ** 2) out[j * cw + i] = r; }
      return { at: (x, y) => { const a = clamp(x / q - .5, 0, cw - 1.001), b = clamp(y / q - .5, 0, ch - 1.001), i = a | 0, j = b | 0, u = a - i, t = b - j, o = j * cw + i; return q * mix(mix(out[o], out[o + (cw > 1 ? 1 : 0)], u), mix(out[o + (ch > 1 ? cw : 0)], out[o + (ch > 1 ? cw : 0) + (cw > 1 ? 1 : 0)], u), t); } };
    }

    /** Raises an outline into a solid: the height of its surface over the middle plane, at every pixel. half and soft are in pixels, by column. */
    function raise(mask, w, h, half, soft) {
      const D = distance(mask, w, h), G = girth(D, w, h), H = new Float32Array(w * h);
      for (let x = 0; x < w; x++) {
        const T = half(x), S = soft(x);
        for (let y = 0; y < h; y++) {
          if (!mask[y * w + x]) continue; let e = y; while (e < h && mask[e * w + x]) e++;
          const r = (e - y) / 2, mid = (y + e - 1) / 2;
          for (let j = y; j < e; j++) {
            const i = j * w + x, d = D[i] - .5, R = Math.max(G.at(x, j), d + .5);
            if (r <= T) { H[i] = Math.sqrt(Math.max(0, r * r - (j - mid) ** 2)); continue; }        // a pipe or a bar: round
            const t = Math.min(T, R * 1.15), b = Math.min(S, R), k = 1 - clamp(d / b); H[i] = t * (Math.sqrt(1 - k * k) * .93 + .07 * Math.sqrt(clamp(d / Math.max(R, 1))));   // a plate with soft edges, very slightly crowned so light rolls across it
          }
          y = e;
        }
      }
      return { D, H: soften(soften(H, w, h, mask), w, h, mask) };
    }
    /** A small blur that never reads past the outline. */
    function soften(v, w, h, mask) {
      const o = new Float32Array(v.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask && !mask[i]) continue; let s = 0, n = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = x + k, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; const q = b * w + a, g = (2 - Math.abs(j)) * (2 - Math.abs(k)); if (mask && !mask[q]) { n += g * .5; continue; } s += v[q] * g; n += g; } o[i] = s / n; } return o;
    }

    /** The grid of triangles over a raised outline. Points just outside are pulled onto the edge, so it stays smooth. */
    function sheet(mask, D, H, w, h, step, cover) {
      const outD = distance(mask.map(v => v ? 0 : 1), w, h), S = new Float32Array(w * h); for (let i = 0; i < S.length; i++) S[i] = cover && (mask[i] ? D[i] : outD[i]) <= 1 ? cover[i] / 255 - .5 : mask[i] ? D[i] - .5 : .5 - outD[i];
      const sd = (x, y) => { x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * w + i; return mix(mix(S[o], S[o + 1], u), mix(S[o + w], S[o + w + 1], u), v); };
      const nx = Math.ceil((w - 1) / step) + 1, ny = Math.ceil((h - 1) / step) + 1, id = new Int32Array(nx * ny).fill(-1), pos = [], uv = [], idx = [];
      const inn = (i, j) => sd(i * step, j * step) > 0, vert = (i, j) => {
        const k = j * nx + i; if (id[k] >= 0) return id[k]; let x = Math.min(i * step, w - 1), y = Math.min(j * step, h - 1), s = sd(x, y), z = 0;
        if (s <= 0) for (let n = 0; n < 3 && s < -.25; n++) { const gx = sd(x + 2, y) - sd(x - 2, y), gy = sd(x, y + 2) - sd(x, y - 2), l = Math.hypot(gx, gy) || 1, m = Math.min(-s, step * 1.5); x = clamp(x + gx / l * m, 0, w - 1); y = clamp(y + gy / l * m, 0, h - 1); s = sd(x, y); }
        else if (s < step * .3) { const gx = sd(x + 1.5, y) - sd(x - 1.5, y), gy = sd(x, y + 1.5) - sd(x, y - 1.5), l = Math.hypot(gx, gy) || 1; x = clamp(x - gx / l * s, 0, w - 1); y = clamp(y - gy / l * s, 0, h - 1); }
        else z = H[Math.round(y) * w + Math.round(x)];
        pos.push(x, y, z); uv.push(x / w, y / h); return id[k] = pos.length / 3 - 1;
      };
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const c = [inn(i, j), inn(i + 1, j), inn(i + 1, j + 1), inn(i, j + 1)], n = c[0] + c[1] + c[2] + c[3]; if (!n) continue;
        const a = vert(i, j), b = vert(i + 1, j), e = vert(i + 1, j + 1), d = vert(i, j + 1);
        if (n === 1 && !c[0] && !c[2]) idx.push(a, b, d, b, e, d); else if (c[0] || c[2]) idx.push(a, b, e, a, e, d); else idx.push(a, b, d, b, e, d);
      }
      return { pos, uv, idx };
    }
    /** A round part, turned on its own middle line. power 2 is a circle; more is squarer. */
    function turned(mask, w, h, deep, power, step, level = 0, around = 40) {
      const rows = []; for (let x = 0; x < w; x += step) { let a = 0; while (a < h && !mask[a * w + x]) a++; if (a === h) { rows.push(null); continue; } let b = h - 1; while (!mask[b * w + x]) b--; rows.push([x, (a + b) / 2, (b - a + 1) / 2]); }
      if (level) { const top = rows.map(r => r && r[1] - r[2]), low = rows.map(r => r && r[1] + r[2]), k = Math.ceil(level / step); rows.forEach((r, i) => { if (!r) return; let a = -1e9; for (let j = Math.max(0, i - k); j <= Math.min(rows.length - 1, i + k); j++) if (top[j] != null) a = Math.max(a, top[j]); a = Math.min(a, top[i] + level); rows[i] = [r[0], (a + low[i]) / 2, (low[i] - a) / 2]; }); }   // measured at the bottom of the rail's teeth
      const pos = [], uv = [], nor = [], idx = [], ring = (r, slope) => {
        const at = pos.length / 3, [x, c, R] = r, z = Math.min(R, deep);
        for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = 2 / power, y = Math.sign(ca) * Math.abs(ca) ** e, q = Math.sign(sa) * Math.abs(sa) ** e;
          pos.push(x, c + R * y, z * q); uv.push(x / w, clamp((c + R * y * .985) / h)); let ny = Math.sign(y) * Math.abs(y) ** (power - 1) / R, nz = Math.sign(q) * Math.abs(q) ** (power - 1) / z; const l = Math.hypot(ny, nz) || 1; ny /= l; nz /= l; const m = Math.hypot(1, slope); nor.push(-slope / m, ny / m, nz / m); }
        return at;
      };
      const cap = (r, way) => { const m = pos.length / 3; pos.push(r[0], r[1], 0); uv.push(r[0] / w, r[1] / h); nor.push(way, 0, 0); const z = Math.min(r[2], deep); for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, e = 2 / power, y = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, q = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e; pos.push(r[0], r[1] + r[2] * y, z * q); uv.push(-1 - Math.hypot(0, 0), 2 + 0); nor.push(way, 0, 0); } for (let i = 0; i < around; i++) idx.push(m, m + 1 + i, m + 2 + i); return m; };
      const caps = []; let last = null, prev = null;
      rows.forEach((r, i) => {
        if (!r) { if (prev) caps.push(cap(prev, 1)); prev = last = null; return; } if (!prev) caps.push(cap(r, -1));
        if (prev && Math.abs(r[2] - prev[2]) > step * .9) { const a = ring(prev, 0), s = Math.sign(r[2] - prev[2]) * 6, b = ring([prev[0], ...prev.slice(1)], s), c = ring([r[0], ...r.slice(1)], s), d = ring(r, 0); join(last, a); join(b, c); last = d; }
        else { const nx = rows[i + 1] ?? r, pv = prev ?? r, a = ring(r, (nx[2] - pv[2]) / Math.max(1, nx[0] - pv[0])); if (last != null) join(last, a); last = a; }
        prev = r;
      }); if (prev) caps.push(cap(prev, 1));
      function join(a, b) { if (a == null) return; for (let i = 0; i < around; i++) idx.push(a + i, b + i, b + i + 1, a + i, b + i + 1, a + i + 1); }
      return { pos, uv, nor, idx };
    }

    /**
     * One part, from its picture to everything the graphics chip needs. job: { data (RGBA), w, h, pad, px, py, box, half, soft (by column,
     * in pixels), turn, teeth, art, step }. Returns { v: x y z, normal, surface position; idx; tone; bump }, or null for an empty picture.
     */
    function forge({ data: a, w, h, pad, px, py, box, half, soft, turn, teeth, art, step }) {
      let edge = new Float32Array(w * h), any = 0; const mask = new Uint8Array(w * h), cover = new Uint8Array(w * h); for (let i = 0; i < edge.length; i++) { edge[i] = a[i * 4 + 3]; if (edge[i] > 127) any++; } if (!any) return null;
      step = step ?? Math.max(2, Math.round(Math.sqrt(any / 9000)));
      if (!turn && !art) for (let n = 0; n < 2; n++) edge = soften(edge, w, h);   // rounds off the tracing's stair steps
      for (let i = 0; i < cover.length; i++) { cover[i] = edge[i]; mask[i] = edge[i] > 127 ? 1 : 0; }
      let mesh, H = null; if (turn) mesh = turned(mask, w, h, half[w >> 1], turn, Math.max(1, Math.min(4, step)), teeth); else { const r = raise(mask, w, h, x => half[x], x => soft[x]); H = r.H; mesh = sheet(mask, r.D, H, w, h, step, cover); }
      // Tones: spread to the pixels just outside so edges don't pick up black, and a surface direction for every pixel.
      const L = new Float32Array(w * h), grey = i => { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = L[i] * 255; }; for (let i = 0; i < L.length; i++) L[i] = mask[i] ? (a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11) / 255 : -1;
      for (let n = 0; n < 3; n++) { const was = L.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (was[i] >= 0) continue; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, y ? i - w : i, y < h - 1 ? i + w : i]) if (was[j] >= 0) { L[i] = was[j]; a.copyWithin(i * 4, j * 4, j * 4 + 3); break; } } }
      for (let i = 0; i < L.length; i++) { if (L[i] < 0) { L[i] = turn ? .05 : .4; grey(i); } a[i * 4 + 3] = 255; }
      if (!art) { const k = soften(soften(L, w, h), w, h); for (let i = 0; i < L.length; i++) { L[i] = L[i] < .12 ? L[i] * .6 + k[i] * .4 : k[i]; grey(i); } }
      const bump = new Uint8Array(w * h * 4), deep = (art ? 1.2 : 2.6) * px, calm = soften(L, w, h), up = (x, y) => { const i = clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1); return (H ? H[i] : 0) + deep * calm[i]; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const gx = -(up(x + 1, y) - up(x - 1, y)) / 2, gy = -(up(x, y + 1) - up(x, y - 1)) / 2, l = Math.hypot(gx, gy, 1), i = (y * w + x) * 4; bump[i] = (gx / l * .5 + .5) * 255; bump[i + 1] = (gy / l * .5 + .5) * 255; bump[i + 2] = bump[i + 3] = 255; }
      const n = mesh.pos.length / 3, v = new Float32Array(n * 8); for (let i = 0; i < n; i++) { v[i * 8] = (mesh.pos[i * 3] - pad) / px + box[0]; v[i * 8 + 1] = (mesh.pos[i * 3 + 1] - pad) / py + box[1]; v[i * 8 + 2] = mesh.pos[i * 3 + 2] / px; v[i * 8 + 3] = mesh.nor?.[i * 3] ?? 0; v[i * 8 + 4] = mesh.nor?.[i * 3 + 1] ?? 0; v[i * 8 + 5] = mesh.nor?.[i * 3 + 2] ?? 1; v[i * 8 + 6] = mesh.uv[i * 2]; v[i * 8 + 7] = mesh.uv[i * 2 + 1]; }
      return { v, idx: new Uint32Array(mesh.idx), tone: a, bump, w, h };
    }
    return { distance, girth, raise, sheet, turned, soften, forge };
  }
  const shapes = geometry(), core = { ...shapes, TURN, HALF, WHOLE };
  if (typeof module === 'object') module.exports = core; root.ShowCore = core;
  if (typeof document === 'undefined') return;

  /* ---------- graphics ---------- */
  const glc = document.createElement('canvas'), gl = glc.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
  // No graphics chip, or a pretend one run by the processor, which would crawl: the page keeps its drawings.
  const chip = gl?.getExtension('WEBGL_debug_renderer_info'), maker = gl ? String(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(maker)) { gl?.getExtension('WEBGL_lose_context')?.loseContext(); root.Show = null; return; }
  // The browser can take the graphics chip back (a driver restart, a sleeping laptop). The page then goes back to its drawings.
  glc.addEventListener('webglcontextlost', () => { root.Show = null; dispatchEvent(new Event('showlost')); });
  const LIGHT = `
uniform float uT,uZ,uSoft,uBeat;uniform float uG[5];uniform vec3 uHue[5];
const float D=2.4;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 hue(float k){int i=int(mod(k,5.));return uHue[i]*uG[i];}
/* The neon frames a ray passes. wide: how much a rough surface spreads them. p is measured from the camera. */
vec3 neon(vec3 p,vec3 rd,float tm,float wide){
  vec3 c=vec3(0.);p.z+=uZ;float s=rd.z>0.?1.:-1.;float k0=s>0.?ceil(p.z/D):floor(p.z/D);
  for(int i=0;i<8;i++){
    float k=k0+s*float(i);float t=(k*D-p.z)/(abs(rd.z)<1e-4?s*1e-4:rd.z);
    if(t<.0004)continue;vec2 q=p.xy+rd.xy*t;
    float v=length(vec2(abs(q.x)-1.9,max(0.,max(q.y-1.25,-1.-q.y))));
    float h=length(vec2(max(0.,abs(q.x)-1.9),q.y-1.25));float d=min(v,h);
    float fl=mod(k,7.)==3.?.72+.28*step(.12,fract(sin(floor(uT*9.)*12.9)*437.)):1.;
    c+=(hue(k)*(.0032/(d*d+.0011+wide*.05)+.024/(d+.13+wide*.3))+vec3(1.)*.00042/(d*d+.00032+wide*.03))*exp(-t*.13)*fl*smoothstep(0.,.1,tm-t);
  }return c*(1.+uBeat*.55);}`;
  const ROOM = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uR,uM,uC;uniform float uF,uRain,uDim;uniform vec4 uCoin;uniform sampler2D uK,uRef;uniform float uHas;${LIGHT}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float relief(vec2 p){return texture(uK,p*.5+.5).r;}
vec4 coin(vec3 ro,vec3 rd,vec3 cp){
  float a=uCoin.w,ca=cos(a),sa=sin(a);const float r=.6,h=.045;
  vec3 q0=ro-cp;q0=vec3(ca*q0.x-sa*q0.z,q0.y,sa*q0.x+ca*q0.z);vec3 d=vec3(ca*rd.x-sa*rd.z,rd.y,sa*rd.x+ca*rd.z);
  float b=dot(q0,d),q=dot(q0,q0)-r*r-h*h;if(b*b-q<0.)return vec4(0,0,0,-1);
  float t=1e5;vec3 n=vec3(0);float sd=d.z>0.?-1.:1.;float tc=(sd*h-q0.z)/d.z;vec2 p=q0.xy+d.xy*tc;
  if(tc>0.&&dot(p,p)<r*r){t=tc;vec2 u=p/r;u.x*=-sd;float e=.006;
    float gx=relief(u+vec2(e,0))-relief(u-vec2(e,0)),gy=relief(u+vec2(0,e))-relief(u-vec2(0,e));n=normalize(vec3(gx*sd*1.15,-gy*1.15,sd));}
  float A=dot(d.xy,d.xy),B=dot(q0.xy,d.xy),C=dot(q0.xy,q0.xy)-r*r,S=B*B-A*C;
  if(S>0.){float ts=(-B-sqrt(S))/A;vec3 w=q0+d*ts;if(ts>0.&&abs(w.z)<h&&ts<t){t=ts;float g=atan(w.y,w.x);n=normalize(vec3(w.xy/r,0.)+vec3(-sin(g),cos(g),0.)*sin(g*110.)*.45);}}
  if(t>1e4)return vec4(0,0,0,-1);
  vec3 N=vec3(ca*n.x+sa*n.z,n.y,-sa*n.x+ca*n.z),P=ro+rd*t,rr=reflect(rd,N);
  vec3 env=neon(P,rr,99.,0.);float soft=smoothstep(.0,.9,rr.y)*1.1+1.5*smoothstep(.45,1.,dot(rr,normalize(vec3(-.55,.3,-.75))))+.55*smoothstep(.6,1.,dot(rr,normalize(vec3(.7,.1,-.65))));
  vec3 gold=vec3(1.,.66,.24);vec3 c=gold*(.1+soft*.72)+gold*min(env,vec3(2.2))*.95+env*.1;
  c+=gold*pow(1.-abs(dot(rd,N)),4.)*.35;return vec4(c,t);}
vec3 floorN(vec2 p){
  float w=noise(p*vec2(5.,2.)+uT*.12)-.5+.5*(noise(p*vec2(13.,6.)-uT*.2)-.5);vec2 g=vec2(w*.05,w*.03);
  for(int i=0;i<2;i++){vec2 q=p*(1.7+float(i)*1.1)+float(i)*7.3,c=floor(q);float s=hash(c),l=fract(uT*(.55+s*.4)+s*9.);vec2 k=fract(q)-.5-(vec2(hash(c+3.1),hash(c+8.7))-.5)*.5;float r=length(k);g+=normalize(k+1e-4)*sin((r-l*.5)*62.)*exp(-abs(r-l*.5)*26.)*(1.-l)*.05*uRain;}
  return normalize(vec3(g.x,1.,g.y));}
void main(){
  vec2 ndc=gl_FragCoord.xy/uR*2.-1.;vec2 uv=(ndc-uC)*vec2(uR.x/uR.y,1.);
  vec3 ro=vec3(uM.x*.16,-.12+uM.y*.06,0.);vec3 rd=normalize(vec3(uv,uF));
  float t=rd.y<-1e-3?(-1.-ro.y)/rd.y:99.;vec3 col=neon(ro,rd,min(t,99.),0.);bool cn=uCoin.z<20.;
  vec3 cp=vec3(uCoin.x,uCoin.y,uCoin.z);
  if(rd.y<-1e-3){vec3 p=ro+rd*t;vec2 w=vec2(p.x,p.z+uZ);vec3 n=floorN(w);vec3 rr=reflect(rd,n);
    float wet=smoothstep(.3,.62,noise(w*.9+3.));float f=mix(.16,.95,pow(1.-max(0.,-rd.y),4.))*mix(.45,1.,wet);
    vec3 e=neon(p,rr,99.,0.);if(cn){vec4 k=coin(p,rr,cp);if(k.w>0.)e=k.rgb*1.2;}
        vec3 near=vec3(0.);float k1=floor(w.y/D);for(int i=0;i<4;i++){float kk=k1-1.+float(i),dz=w.y-kk*D,dx=abs(p.x)-1.9;near+=hue(kk)*exp(-dz*dz*1.1)/(dx*dx*1.4+.55);}
    e*=exp(-t*.075);if(uHas>0.){vec2 s=gl_FragCoord.xy/uR+vec2(n.x,n.z*2.2)*.8/(1.+t*.5);vec4 r=texture(uRef,s)*.4+texture(uRef,s+vec2(.0022,.004))*.2+texture(uRef,s-vec2(.0022,.004))*.2+texture(uRef,s+vec2(0.,.009))*.2;col=col*(1.-r.a*.6)+r.rgb*r.rgb*mix(.7,1.5,wet);}col+=e*f+near*.05*(.6+.4*hash(floor(w*90.)))*exp(-t*.12);}
  col*=uDim;
  if(cn){vec4 k=coin(ro,rd,cp);if(k.w>0.)col=k.rgb;}
  float rain=0.;for(int i=0;i<3;i++){float s=float(i);vec2 q=uv*vec2(26.+s*17.,1.1+s*.35);q.x+=uv.y*1.6;float c=floor(q.x),h=hash(vec2(c,s));float y=fract(q.y+uT*(1.5+h*.9)+h*13.);rain+=smoothstep(.93,1.,y)*(1.-smoothstep(.0,.42,abs(fract(q.x)-.5)))*step(.62,h)*(.34-s*.08);}
  col+=uRain*rain*(col*.7+vec3(.045,.055,.075));
  col=1.-exp(-col*1.25);col=pow(col,vec3(.92));col+=(hash(gl_FragCoord.xy+fract(uT))-.5)*.018;
  o=vec4(col+vec3(.012,.013,.02),1.);}`;
  const VS = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;
uniform mat4 uP,uW;uniform vec3 uOff;uniform float uSide;out vec3 vP,vN;out vec2 vT;
void main(){vec4 w=uW*vec4(p.xy+uOff.xy,p.z*uSide+uOff.z,1.);vP=w.xyz;vN=vec3(n.xy,n.z*uSide);vT=t;gl_Position=uP*w;}`;
  const FS = `#version 300 es
precision highp float;in vec3 vP,vN;in vec2 vT;out vec4 o;
uniform sampler2D uTone,uBump;uniform mat4 uW;uniform vec3 uEye,uAcc;uniform float uSide,uFull,uGold,uWave,uHot,uArt,uFade,uPick,uSteel,uFlash,uLamp;${LIGHT}
void main(){
  if(uPick>0.){o=vec4(uPick/255.,0.,0.,1.);return;}
  bool cap=vT.x<-.5;vec2 uv=cap?vec2(.5):vT;vec4 tone=texture(uTone,uv);vec4 b=texture(uBump,uv);vec2 g=(b.xy*2.-1.);
  vec3 n;if(cap)n=vN;else if(uFull>.5){n=vec3(g,sqrt(max(0.,1.-dot(g,g))));n.z*=uSide;vec3 fn=normalize(cross(dFdx(vP),dFdy(vP)));}
  else n=normalize(vN+vec3(g*.9,0.)*(1.-.6*abs(vN.y)));
  vec3 N=normalize(mat3(uW)*n);
  if(uFull>.5&&!cap){vec3 G=normalize(cross(dFdx(vP),dFdy(vP)));vec3 V0=normalize(uEye-vP);if(dot(G,V0)<0.)G=-G;vec3 zz=normalize(mat3(uW)*vec3(0.,0.,1.));if(abs(dot(G,zz))<.35&&abs(dot(N,zz))>.75)N=G;}
  vec3 V=normalize(uEye-vP);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
  vec3 R=reflect(-V,N);float nv=max(dot(N,V),0.),fr=pow(1.-nv,5.);
  float lum=cap?.07:dot(tone.rgb,vec3(.3,.59,.11));
  float rough=mix(mix(.3,.13,uSteel),.12,uGold);rough+=(.45-lum)*.12*(1.-uArt);
  vec3 base=cap?vec3(.02):mix(vec3(.60,.68,.84)*pow(lum,1.6)*.62,pow(tone.rgb,vec3(1.7))*.9,uArt);
  float dirt=cap?.25:smoothstep(.02,.2,lum);
  float edge=uWave-vT.x;float gold=uGold*smoothstep(0.,.02,edge);
  vec3 gc=vec3(1.,.72,.3)*mix(.3,1.1,smoothstep(.05,.7,lum));base=mix(base,gc,gold);
  vec3 spec=mix(mix(vec3(.15,.165,.2)*mix(.45,1.5,smoothstep(.25,.75,lum)),base+.06,mix(.2,.85,uSteel)),gc,gold);if(uArt>.5)spec=mix(vec3(.05),spec,smoothstep(.2,.55,lum));
  /* The studio: a long strip overhead, tall panels either side of the camera, and the neon frames all around. */
  float wide=rough*rough*2.,blur=.08+rough*.9;vec3 env=neon(vP,R,99.,wide);float side=atan(R.x,-R.z);
  float strip=smoothstep(.3+blur,.02,abs(R.z+.12))*smoothstep(.2-blur*.4,.7,R.y),rise=smoothstep(-.5-blur,.2,R.y)*smoothstep(1.05+blur*.4,.6,R.y);
  float left=smoothstep(.3+blur,.1,abs(side+1.15))*rise,right=smoothstep(.12+blur*.5,.02,abs(side-1.42))*rise,back=smoothstep(.5+blur*.5,.2,abs(abs(side)-2.5))*rise;
  vec3 sky=(vec3(.93,.97,1.05)*(strip*3.6+left*2.6)+mix(vec3(1.),uAcc,.5)*(right*1.8+back*.9)+vec3(.5,.58,.75)*(.05+.16*smoothstep(-.4,1.,R.y)))*uLamp;
  float up=clamp((vP.y+.75)/1.5,0.,1.),sweep=vP.x*.55+vP.y*.35+N.x*2.6;
  vec3 face=vec3(.86,.93,1.08)*(.1+.95*up*up*exp(-pow(sweep-.05,2.)*1.5)+.35*exp(-pow(sweep+1.15,2.)*9.))*smoothstep(.55,1.,nv)*uLamp*1.25;
  float under=smoothstep(.2,-1.,N.y);
  vec3 dif=vec3(.85,.92,1.1)*(.05+.3*max(N.y,0.)+.26*max(dot(N,normalize(vec3(-.6,.45,-.66))),0.))*uLamp+uAcc*(.05+.12*under);
  vec3 c=base*dif*(1.-.6*gold)*1.5+(spec+(1.-spec)*fr*.6)*(sky+face+min(env,vec3(3.))*mix(mix(.12,.5,uSteel),1.5,smoothstep(.3,.85,1.-nv)))*mix(.12,1.,dirt);
  c+=uAcc*pow(1.-nv,3.6)*.34*dirt;                                   /* the glow around its edge */
  c+=vec3(1.,.8,.4)*uGold*exp(-abs(edge)*42.)*1.6*step(vT.x,2.)*step(edge,.4)*step(-.1,edge)*(1.-step(1.2,uWave));
  c+=uAcc*uHot*(.16+.9*pow(1.-nv,2.));c+=vec3(1.)*uFlash*(.35+pow(1.-nv,2.));
  c=1.-exp(-c*1.3);c=pow(c,vec3(.9));o=vec4(c,1.)*uFade;}`;
  function program(v, f) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } return { p, u };
  }
  let room, solid; try { room = program('#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}', ROOM); solid = program(VS, FS); } catch (e) { console.warn('The 3D view is off:', e.message); root.Show = null; return; }
  const tri = gl.createVertexArray(), tb = gl.createBuffer(); gl.bindVertexArray(tri); gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); { const l = gl.getAttribLocation(room.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null);
  const texture = (src, w, h, mip = true) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };

  /* ---------- from drawing to solid ---------- */
  const INK = `.b{fill:#666}.st{fill:#a8a8a8}.m{fill:#868686}.h{fill:#b0b0b0}.d{fill:#101010}.k{fill:none;stroke:#1c1c1c;stroke-width:3}.e{fill:none;stroke:#8a8a8a;stroke-width:3}.w{fill:none;stroke:#2a2a2a;stroke-width:5}.c{fill:none;stroke:#b5b5b5;stroke-width:9}.cb{fill:none;stroke:#555;stroke-width:14}.sw{fill:none;stroke:#a0a0a0;stroke-width:9}.lv{fill:#b9ff6a}.sl{fill:none;stroke:#3a3a3a;stroke-width:62}.sl2{fill:none;stroke:#777;stroke-width:3;stroke-dasharray:10 8}.pad{stroke:#333;stroke-width:104}.hair{fill:none;stroke:#1a2233;stroke-width:2.4;opacity:.75}.shine{fill:none;stroke:#fff;stroke-width:2.4;opacity:.4}`;
  /** The definitions a drawing points at, and the ones those point at. */
  function defs(text, seen = new Set()) { let out = ''; for (const [, id] of text.matchAll(/(?:href="#|url\(#)([^")]+)/g)) { if (seen.has(id)) continue; seen.add(id); const el = document.getElementById(id); if (el) { const s = el.outerHTML; out += defs(s, seen) + s; } } return out; }
  async function paint(svg, [x0, y0, x1, y1], w, h) {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="none"><style>${INK}</style><defs>${defs(svg)}</defs><g>${svg}</g></svg>`);
    await img.decode(); const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h);
  }
  /** Shapes are worked out on other processor cores, so nothing on screen stutters meanwhile. Without workers it happens here. */
  const crew = []; let calls = 0; const waiting = new Map();
  try {
    const url = URL.createObjectURL(new Blob([`const { forge } = (${geometry})(); onmessage = ({ data: { id, job } }) => { try { const r = forge(job); postMessage({ id, r }, r ? [r.v.buffer, r.idx.buffer, r.tone.buffer, r.bump.buffer] : []); } catch (e) { postMessage({ id, e: String(e) }); } };`], { type: 'text/javascript' }));
    for (let i = 0, n = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4); i < n; i++) { const w = new Worker(url); w.load = 0; w.onmessage = ({ data: { id, r, e } }) => { const c = waiting.get(id); waiting.delete(id); w.load--; if (e) c.no(new Error(e)); else c.ok(r); }; w.onerror = () => { w.dead = true; for (const [id, c] of waiting) if (c.w === w) { waiting.delete(id); c.no(new Error('worker')); } }; crew.push(w); }
  } catch { crew.length = 0; }
  const forge = job => { const able = crew.filter(w => !w.dead).sort((a, b) => a.load - b.load)[0]; if (!able) return shapes.forge(job); const copy = job.data.slice(); return new Promise((ok, no) => { const id = ++calls; waiting.set(id, { ok, no, w: able }); able.load++; able.postMessage({ id, job }, [job.data.buffer]); }).catch(() => shapes.forge({ ...job, data: copy })); };

  const cache = new Map(), ROOM_FOR = 7e7; let held = 0;                // surface pixels kept on the graphics chip
  /** One part as a mesh with its surface. spec: { half(x), soft(x), turn, art, steel }, x in drawing units from the left of the box. */
  function part(svg, box, scale, spec, key) {
    const id = `${key ?? svg}|${scale.toFixed(3)}`; if (cache.has(id)) { const v = cache.get(id); cache.delete(id); cache.set(id, v); return v; }
    const job = (async () => {
      const pad = 3, w = Math.max(8, Math.min(2048, Math.round((box[2] - box[0]) * scale) + pad * 2)), h = Math.max(8, Math.min(1400, Math.round((box[3] - box[1]) * scale) + pad * 2)), px = (w - pad * 2) / (box[2] - box[0]), py = (h - pad * 2) / (box[3] - box[1]);
      const half = new Float32Array(w), soft = new Float32Array(w); for (let x = 0; x < w; x++) { half[x] = Math.max(1.2, spec.half((x - pad) / px) * px); soft[x] = Math.max(1.2, spec.soft((x - pad) / px) * px); }
      const d = await paint(svg, [box[0] - pad / px, box[1] - pad / py, box[2] + pad / px, box[3] + pad / py], w, h), r = await forge({ data: d.data, w, h, pad, px, py, box, half, soft, turn: spec.turn, teeth: spec.teeth ? spec.teeth * px : 0, art: !!spec.art }); if (!r) return null;
      const teeth = spec.teeth ? await part(svg, box, scale, { half: () => 41, soft: () => 5 }, `${key ?? svg}~teeth`) : null;
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, r.v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, c, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
      const mesh = { id, vao, vb, ib, n: r.idx.length, tone: texture(new Uint8Array(r.tone.buffer), w, h), bump: texture(r.bump, w, h), turn: !!spec.turn, art: spec.art ? 1 : 0, steel: spec.steel ?? 0, px: w * h, teeth, used: performance.now() };
      held += mesh.px; tidy(); return mesh;
    })();
    cache.set(id, job); job.then(m => { if (!m) return; }, () => cache.delete(id)); return job;
  }
  /** Lets go of the parts not drawn for longest once there are too many. Whoever needs one again asks for its model again. */
  async function tidy() {
    if (held < ROOM_FOR) return; const now = performance.now();
    for (const [id, job] of [...cache]) { if (held < ROOM_FOR * .8) return; const m = await job.catch(() => null); if (!m || m.gone || now - m.used < 8000 || cache.get(id) !== job) continue; cache.delete(id); m.gone = true; held -= m.px; gl.deleteTexture(m.tone); gl.deleteTexture(m.bump); gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }
  }

  /** How thick a drawn item is and how it is rounded, from what it is. Everything in hundredths of an inch. */
  function specFor(item, g, box) {
    const r = item.role, wide = box[2] - box[0], at = (h, s) => ({ half: () => h, soft: () => s }); if (item.solid) { const { half, soft, ...rest } = item.solid; return { ...at(half, soft), ...rest }; }   // props that say for themselves
    if (TURN[r]) return { ...at(HALF[r] ?? 400, 10), turn: TURN[r], teeth: r === 'Handguard' ? 13 : 0, steel: /Gas tube|Buffer spring/.test(r) ? .8 : /Barrel|Muzzle/.test(r) ? .35 : 0 };
    if (r === 'Knife' || r === 'Sword') {                              // a thin ground blade, and a handle you can hold
      const key = item.svg.match(/#s-([^"]+)/)?.[1], k = root.KNIFE_ART?.[key], s = root.SWORD_ART?.[key], heel = k ? k.heel * k.width / 1000 : s?.open ? (s.open - s.blade) * 100 : wide * .4, guard = s ? 34 : 0, slab = k ? 36 : 52;
      const near = x => smooth(clamp((x - heel + (k ? 10 : 6)) / (k ? 24 : 12)));
      return { half: x => { const h = mix(slab, k ? 9 : 11, near(x)); return guard && Math.abs(x - heel + 10) < 40 ? Math.max(h, 40) : h; }, soft: x => mix(k ? 26 : 60, 400, near(x)), art: true, steel: 1 };
    }
    const kind = /Pistol|Rifle|Shotgun/.test(r) ? WHOLE[r.toLowerCase()] : null; if (kind) return at(kind, r === 'Pistol' ? 17 : 20);
    if (/scope|magnifier|holographic|red dot$/i.test(r)) return at(HALF[r] ?? (/scope/i.test(r) ? 105 : 70), 26);
    return at(HALF[r] ?? 45, { Stock: 34, 'Stock or brace': 34, Grip: 32, Magazine: 12, 'Recoil pad': 40, 'Upper receiver': 16, 'Lower receiver': 12, Sling: 8 }[r] ?? 12);
  }
  /** The whole drawing as a model: every part solid, in place. scale is pixels per drawing unit for the surface. */
  async function model(g, scale) {
    const parts = await Promise.all(g.items.map(async (i, n) => {
      if (i.back || i.box.some(v => !Number.isFinite(v)) || i.box[2] - i.box[0] < 1) return null;   // back: what shows through the holes in a flat drawing
      // The same traced part in a new place is the same mesh, moved.
      const m = i.svg.match(/^<use href="#s-([^"]+)" transform="translate\((-?[\d.]+) (-?[\d.]+)\)"\/>$/), off = m ? [+m[2], +m[3]] : [0, 0], box = m ? i.box.map((v, k) => v - off[k % 2]) : i.box, svg = m ? `<use href="#s-${m[1]}"/>` : i.svg;
      const mesh = await part(svg, box, scale, specFor(i, g, box), `${i.role}:${svg}`).catch(() => null);
      return mesh && { mesh, off, box: i.box, role: i.role, sku: i.sku, name: i.name, move: i.move, inside: !!i.inside, id: n + 1, in: 1, hot: 0, gold: 0, flash: 0 };
    }));
    return { parts: parts.filter(Boolean), frame: g.frame, apart: g.apart, get gone() { return this.parts.some(p => p.mesh.gone); } };
  }

  /* ---------- drawing a view ---------- */
  const m4 = { mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; } };
  /** Where a model sits: turned by yaw, tipped by pitch, middle of its frame at pos. */
  function place([cx, cy], s, yaw, pitch, roll, pos) {
    const [a, b, c, d, e, f] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    const R = [[a * e + b * d * f, -a * f + b * d * e, b * c], [c * f, c * e, -d], [-b * e + a * d * f, b * f + a * d * e, a * c]], S = [s, -s, -s];
    const o = new Float32Array(16); for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) o[k * 4 + r] = R[r][k] * S[k];
    for (let r = 0; r < 3; r++) o[12 + r] = pos[r] - o[r] * cx - o[4 + r] * cy; o[15] = 1; return o;
  }
  const FLOOR = -1; let refl = null, size = [0, 0];
  function fit(w, h) { if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); } size = [w, h]; }
  function mirror(w, h) { if (refl?.w === w && refl.h === h) return refl; if (refl) { gl.deleteTexture(refl.t); gl.deleteFramebuffer(refl.f); gl.deleteRenderbuffer(refl.d); } const t = texture(new Uint8Array(w * h * 4), w, h, false), f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return refl = { t, f, d, w, h }; }
  const rgb = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 1.6);
  const NEON = ['#ff2a4d', '#2cc8ff', '#a56bff', '#2dffb5', '#ff9a1f'];
  /**
   * Draws one frame and copies it onto a canvas of the page.
   * v: { w, h, eye:[x,y], f, c:[x,y], z, t, hues, glow, acc, room, rain, dim, beat, coin, lamp, things:[{ model, s, yaw, pitch, roll, pos, apart, fade, gone }] }
   */
  function draw(cv, v) {
    const { w, h } = v, [cx, cy] = v.c ?? [0, 0], F = v.f ?? 1.75, eye = [(v.eye?.[0] ?? 0) * .16, -.12 + (v.eye?.[1] ?? 0) * .06, 0], asp = w / h, n = .05, f = 60, A = (f + n) / (f - n), B = -2 * f * n / (f - n);
    const P = new Float32Array([F / asp, 0, 0, 0, 0, F, 0, 0, cx, cy, A, 1, -eye[0] * F / asp, -eye[1] * F, B, 0]), hues = (v.hues ?? NEON).flatMap(rgb), acc = rgb(v.acc ?? '#e3b34c');
    fit(w, h);
    const lights = u => { gl.uniform1f(u.uT, v.t ?? 0); gl.uniform1f(u.uZ, v.z ?? 0); gl.uniform1f(u.uBeat, v.beat ?? 0); gl.uniform1fv(u.uG, v.glow ?? [1, 1, 1, 1, 1]); gl.uniform3fv(u.uHue, hues); };
    const now = performance.now(), things = (flip, H, only) => {
      gl.useProgram(solid.p); const u = solid.u; lights(u); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uAcc, acc); gl.uniform1i(u.uTone, 0); gl.uniform1i(u.uBump, 1); gl.uniform1f(u.uLamp, v.lamp ?? 1); gl.uniformMatrix4fv(u.uP, false, P); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      for (const g of v.things) {
        const k = g.apart ?? 0, F0 = g.model.frame, F1 = g.model.apart ?? F0, mid = [0, 1].map(i => mix((F0[i] + F0[i + 2]) / 2, (F1[i] + F1[i + 2]) / 2, k)), W = place(g.mid ?? mid, g.s, g.yaw ?? 0, g.pitch ?? 0, g.roll ?? 0, g.pos); if (flip) for (let c = 0; c < 4; c++) W[c * 4 + 1] = (c === 3 ? 2 * FLOOR : 0) - W[c * 4 + 1];
        gl.uniformMatrix4fv(u.uW, false, W);
        for (const p of g.model.parts) for (const q of p.mesh.teeth ? [p.mesh, p.mesh.teeth] : [p.mesh]) {
          q.used = now; if (q.gone) continue;
          if (p.inside && k < .02 || p.hide) continue; const m = p.move ?? [0, 0], away = 1 - p.in, o = [p.off[0] + m[0] * (k + away * .55), p.off[1] + m[1] * (k + away * .55)];
          gl.uniform3f(u.uOff, o[0], o[1], 0); gl.uniform1f(u.uFull, q.turn ? 0 : 1); gl.uniform1f(u.uArt, q.art); gl.uniform1f(u.uSteel, q.steel); gl.uniform1f(u.uGold, p.gold > 0 ? 1 : 0); gl.uniform1f(u.uWave, p.gold * 1.25); gl.uniform1f(u.uHot, p.hot); gl.uniform1f(u.uFlash, p.flash); gl.uniform1f(u.uFade, only ? 1 : (g.fade ?? 1) * clamp(p.in * 3)); gl.uniform1f(u.uPick, only ? p.id : 0);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.tone); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q.bump); gl.bindVertexArray(q.vao);
          for (const s of q.turn ? [1] : [1, -1]) { gl.uniform1f(u.uSide, s); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0); }
        }
      } gl.bindVertexArray(null);
    };
    gl.clearColor(0, 0, 0, 0); gl.disable(gl.BLEND);
    if (v.pick) { const m = mirror(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(false, h, true); const px = new Uint8Array(4); gl.readPixels(v.pick[0], h - 1 - v.pick[1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return px[0]; }
    if (v.room !== false) {
      const near = v.things.length && !v.dry, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      if (near) { const m = mirror(hw, hh); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, hw, hh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(true, hh); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.useProgram(room.p); const u = room.u; lights(u); gl.uniform2f(u.uR, w, h); gl.uniform2f(u.uM, v.eye?.[0] ?? 0, v.eye?.[1] ?? 0); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uF, F); gl.uniform1f(u.uRain, v.rain ?? 1); gl.uniform1f(u.uDim, v.dim ?? 1); gl.uniform4fv(u.uCoin, v.coin ?? [0, 0, 99, 0]); gl.uniform1f(u.uHas, near ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, coinFace); gl.uniform1i(u.uK, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, near ? refl.t : coinFace); gl.uniform1i(u.uRef, 1); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    } else { gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    if (v.things.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); things(false, h); }
    if (cv) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const x = cv.getContext('2d'); if (v.room === false) x.clearRect(0, 0, w, h); x.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h); }
  }
  let coinFace = texture(new Uint8Array([0, 0, 0, 255]), 1, 1); const setCoin = c => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); coinFace = t; };

  root.Show = { gl, glc, model, draw, place, setCoin, cache, NEON, FLOOR };
})(globalThis);
