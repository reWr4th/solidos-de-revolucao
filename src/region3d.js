// =============================================================================
//  Sólido (ou superfície) gerado por uma região definida por desigualdades:
//  a fronteira roda em torno do eixo (y = c ou x = c); com θ < 360° juntam-se
//  as secções de corte (a própria região, nas posições φ = 0 e φ = θ).
//  Devolve a mesma estrutura que buildSolid (geometry.js).
// =============================================================================

import { regionShape, displayBox } from './region.js';
import { rotator, sweep, merge, TAU } from './geometry.js';

function polyline3D(xs, ys, rot, phi) {
  const out = new Float32Array(xs.length * 3);
  const c = Math.cos(phi), s = Math.sin(phi);
  for (let i = 0; i < xs.length; i++) rot(xs[i], ys[i], c, s, out, i * 3);
  return out;
}

// faixa da região (entre as cadeias inferior e superior) rodada de φ
function stripFace(st, rot, phi) {
  const m = Math.min(st.lo.length, st.hi.length);
  const pos = new Float32Array(m * 2 * 3);
  const c = Math.cos(phi), s = Math.sin(phi);
  for (let i = 0; i < m; i++) {
    rot(st.lo[i][0], st.lo[i][1], c, s, pos, i * 6);
    rot(st.hi[i][0], st.hi[i][1], c, s, pos, i * 6 + 3);
  }
  const idx = new Uint32Array((m - 1) * 6);
  let k = 0;
  for (let i = 0; i < m - 1; i++) {
    const P = 2 * i, Q = 2 * i + 1, P1 = 2 * i + 2, Q1 = 2 * i + 3;
    idx[k++] = P; idx[k++] = Q; idx[k++] = Q1;
    idx[k++] = P; idx[k++] = Q1; idx[k++] = P1;
  }
  return { pos, idx };
}

export function buildRegionSolid({ R, axis, c = 0, theta, res = 2, surface = false }) {
  const full = theta >= TAU - 1e-9;
  const nTfull = [0, 48, 96, 160][res] || 96;
  const nT = full ? nTfull : Math.max(6, Math.ceil((nTfull * theta) / TAU));
  const box = displayBox(R);
  const empty = { full, nT, lateral: { pos: new Float32Array(0), idx: new Uint32Array(0) }, ends: { pos: new Float32Array(0), idx: new Uint32Array(0) }, caps: null, mesh: new Float32Array(0), curve0: [], curveT: null, rims: [], surface, outline0: [], outlineT: null, bounds: { min: [-1, -1, -1], max: [1, 1, 1] }, region: true };
  if (!box) return empty;
  const sh = regionShape(R, { x0: box.x0, x1: box.x1, y0: box.y0, y1: box.y1, n: [0, 180, 360, 640][res] || 360 });
  if (!sh) return empty;
  const rot = rotator(axis, c);
  const scale = Math.max(box.x1 - box.x0, box.y1 - box.y0, 1);
  const eps = 2e-4 * scale;

  // fronteira varrida; na superfície a face da frente fica para fora da região
  const parts = [];
  for (const ch of sh.chains) {
    const xs = ch.pts.map((p) => p[0]), ys = ch.pts.map((p) => p[1]);
    if (xs.length < 2) continue;
    const flip = (i) => {
      const x0 = xs[i], y0 = ys[i], x1 = xs[i + 1], y1 = ys[i + 1];
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      const sg = (axis === 'x' ? Math.sign(my - c) : Math.sign(mx - c)) || 1;
      return R.inside(mx + sg * nx * eps, my + sg * ny * eps);
    };
    parts.push(sweep(xs, ys, rot, theta, nT, full, flip));
  }
  const lateral = merge(parts);
  let caps = null;
  if (!surface && !full) {
    const faces = [];
    for (const st of sh.strips) { faces.push(stripFace(st, rot, 0), stripFace(st, rot, theta)); }
    caps = merge(faces);
  }
  // malha: meridianos (fronteira em K ângulos) e paralelos
  const segs = [];
  const tmp = new Float64Array(6);
  const addSeg = (x1, y1, p1, x2, y2, p2) => {
    rot(x1, y1, Math.cos(p1), Math.sin(p1), tmp, 0);
    rot(x2, y2, Math.cos(p2), Math.sin(p2), tmp, 3);
    segs.push(tmp[0], tmp[1], tmp[2], tmp[3], tmp[4], tmp[5]);
  };
  const K = full ? 16 : Math.max(1, Math.round((16 * theta) / TAU));
  for (let k = 0; k < (full ? K : K + 1); k++) {
    const phi = (theta * k) / K;
    for (const ch of sh.chains) for (let i = 0; i < ch.pts.length - 1; i++) addSeg(ch.pts[i][0], ch.pts[i][1], phi, ch.pts[i + 1][0], ch.pts[i + 1][1], phi);
  }
  const nC = Math.max(6, Math.round((72 * theta) / TAU));
  for (const ch of sh.chains) {
    const step = Math.max(1, Math.floor(ch.pts.length / 8));
    for (let i = 0; i < ch.pts.length; i += step) {
      const [x, y] = ch.pts[i];
      for (let j = 0; j < nC; j++) addSeg(x, y, (theta * j) / nC, x, y, (theta * (j + 1)) / nC);
    }
  }
  const curve0 = sh.chains.map((ch) => polyline3D(ch.pts.map((p) => p[0]), ch.pts.map((p) => p[1]), rot, 0));
  const curveT = full ? null : sh.chains.map((ch) => polyline3D(ch.pts.map((p) => p[0]), ch.pts.map((p) => p[1]), rot, theta));
  // caixa envolvente da rotação completa
  let min, max;
  if (axis === 'x') {
    const Rr = Math.max(Math.abs(box.y0 - c), Math.abs(box.y1 - c), 1e-6);
    min = [box.x0, c - Rr, -Rr]; max = [box.x1, c + Rr, Rr];
  } else {
    const X = Math.max(Math.abs(box.x0 - c), Math.abs(box.x1 - c), 1e-6);
    min = [c - X, box.y0, -X]; max = [c + X, box.y1, X];
  }
  return {
    full, nT, lateral, ends: { pos: new Float32Array(0), idx: new Uint32Array(0) }, caps,
    mesh: new Float32Array(segs), curve0, curveT, rims: [], surface,
    outline0: [], outlineT: null, bounds: { min, max }, region: true, truncated: box.truncated,
  };
}
