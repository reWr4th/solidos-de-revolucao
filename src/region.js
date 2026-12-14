// =============================================================================
//  Regiões definidas por desigualdades em x e y (interseção das condições).
//
//  Tudo assenta em cortes (fatias): numa reta t = constante, a região é uma
//  união de intervalos em s. Cortes verticais: t = x, s = y. Cortes
//  horizontais (swap): t = y, s = x. Quando uma condição é polinomial de grau
//  ≤ 2 em s, as extremidades vêm da fórmula resolvente (exatas, e com a
//  expressão simbólica para o painel de integração); caso contrário procuram-se
//  numericamente.
//
//  Rotação em torno da reta s = c (eixo Ox: y = c; eixo Oy: x = c, com swap):
//    V = ∫ [ (θ − m)/2 · (Σ₊ + Σ₋) + m/2 · Σ∪ ] dt,   Σ = Σ (R² − r²)
//  em que Σ₊, Σ₋ são as coroas das partes acima/abaixo do eixo e Σ∪ as da
//  união (as duas partes sobrepõem-se num ângulo m = máx(0, 2(θ − π))).
//  A área da superfície é (θ − m)·L + m·L∪, com L = ∫ ρ ds ao longo da fronteira.
// =============================================================================

import { compile2, derivative } from './parser.js';
import * as C from './cas.js';
import { improper } from './numerics.js';

const TAU = Math.PI * 2;
const ALL = () => ({ lo: -Infinity, hi: Infinity, tl: { k: -1, r: 'inf' }, th: { k: -1, r: 'inf' } });

// ------------------------------------------------------------ preparação --
export function prepareRegion(reg) {
  const cons = reg.constraints.map((c, k) => {
    const fn = compile2(c.h);
    let S = null;
    try { S = C.fromAST(c.h); } catch (e) { S = null; }
    const py = S ? C.polyIn(S, 'y', 2) : null, px = S ? C.polyIn(S, 'x', 2) : null;
    const ev = (P, v) => (P ? P.map((Q) => (Q.length ? (t) => C.evalSum(Q, { [v]: t }) : null)) : null);
    const hx = derivative(c.h, 'x'), hy = derivative(c.h, 'y');
    const nd = (f, i) => (x, y) => {
      const h = 1e-6 * (1 + Math.abs(i ? y : x));
      return i ? (f(x, y + h) - f(x, y - h)) / (2 * h) : (f(x + h, y) - f(x - h, y)) / (2 * h);
    };
    return {
      ...c, k, fn, S,
      poly: { y: py, x: px },
      coef: { y: ev(py, 'x'), x: ev(px, 'y') },
      gx: hx ? compile2(hx) : nd(fn, 0),
      gy: hy ? compile2(hy) : nd(fn, 1),
    };
  });
  const R = { ...reg, cons, cache: new Map() };
  // ordem: exatas primeiro (por cortes verticais: em y; horizontais: em x)
  const ex = (c, v) => !!c.coef[v];
  R.order = [
    [...cons.filter((c) => ex(c, 'y')), ...cons.filter((c) => !ex(c, 'y'))],
    [...cons.filter((c) => ex(c, 'x')), ...cons.filter((c) => !ex(c, 'x'))],
  ];
  R.inside = (x, y) => cons.every((c) => c.fn(x, y) >= 0);
  R.box = scanBox(R);
  return R;
}

// ------------------------------------------------------- caixa da região --
// Procura pontos dentro em grelhas cada vez maiores; diz em que lados a região é ilimitada.
function scanBox(R) {
  let best = null, L1 = 0, core = null;
  for (const L of [1, 3, 10, 30, 100, 300, 1000, 3000, 10000]) {
    const N = 120, h = (2 * L) / N;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, n = 0;
    const touch = { l: false, r: false, b: false, t: false };
    for (let i = 0; i <= N; i++) {
      const x = -L + i * h;
      for (let j = 0; j <= N; j++) {
        const y = -L + j * h;
        if (!R.inside(x, y)) continue;
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (i === 0) touch.l = true; if (i === N) touch.r = true;
        if (j === 0) touch.b = true; if (j === N) touch.t = true;
      }
    }
    if (n) {
      if (!L1) { L1 = L; core = { x0, x1, y0, y1 }; } // escala característica: a primeira grelha que apanha a região
      best = { L, L1, core, h, x0, x1, y0, y1, touch, n };
      if (!touch.l && !touch.r && !touch.b && !touch.t) break;
    }
  }
  return best;
}

// ------------------------------------------------------------- fatias --
// conjunto {s : h(t, s) > 0} de uma condição na reta t
function consSet(c, t, swap, win, I = null) {
  const co = swap ? c.coef.x : c.coef.y;
  const tag = (r) => ({ k: c.k, r });
  if (co) {
    const c0 = co[0] ? co[0](t) : 0, c1 = co[1] ? co[1](t) : 0, c2 = co[2] ? co[2](t) : 0;
    if (!Number.isFinite(c0) || !Number.isFinite(c1) || !Number.isFinite(c2)) return [];
    // coeficiente "nulo" por cancelamento numérico (relativo aos coeficientes em s, não ao termo
    // independente: em y > x² com x enorme, o coeficiente 1 de y não é desprezável)
    const sc = Math.abs(c1) + Math.abs(c2);
    const z = (v) => Math.abs(v) <= 1e-13 * sc;
    if (co[2] && !z(c2)) {
      const D = c1 * c1 - 4 * c2 * c0;
      if (D <= 0) return c2 > 0 ? [ALL()] : [];
      const sq = Math.sqrt(D);
      const q = -0.5 * (c1 + (c1 >= 0 ? sq : -sq));
      // q/c2 é a raiz "−" se c1 ≥ 0, "+" se c1 < 0 (fórmula resolvente (−b ∓ √Δ)/(2a))
      let ra = { v: q / c2, r: c1 >= 0 ? '-' : '+' }, rb = { v: c0 / q, r: c1 >= 0 ? '+' : '-' };
      if (ra.v > rb.v) [ra, rb] = [rb, ra];
      if (c2 > 0) return [{ lo: -Infinity, hi: ra.v, tl: { k: -1, r: 'inf' }, th: tag(ra.r) }, { lo: rb.v, hi: Infinity, tl: tag(rb.r), th: { k: -1, r: 'inf' } }];
      return [{ lo: ra.v, hi: rb.v, tl: tag(ra.r), th: tag(rb.r) }];
    }
    if (co[1] && !z(c1)) {
      const r = -c0 / c1;
      return c1 > 0 ? [{ lo: r, hi: Infinity, tl: tag('lin'), th: { k: -1, r: 'inf' } }] : [{ lo: -Infinity, hi: r, tl: { k: -1, r: 'inf' }, th: tag('lin') }];
    }
    return c0 > 0 ? [ALL()] : [];
  }
  // numérico: amostra e bissecção, só onde as outras condições ainda deixam (I) e dentro da janela;
  //  se a região continua para lá da janela, procura o fim mais longe (ou conclui que é ∞)
  const [w0, w1] = win;
  const g = (s) => { const v = swap ? c.fn(s, t) : c.fn(t, s); return Number.isFinite(v) ? v : -1; };
  const pos = (s) => g(s) > 0;
  const bis = (a, b, pa) => { for (let it = 0; it < 64; it++) { const m = 0.5 * (a + b); if (pos(m) === pa) a = m; else b = m; } return 0.5 * (a + b); };
  const march = (from, dir) => {
    let a = from, step = Math.max(1, Math.abs(from));
    for (let j = 0; j < 44; j++) {
      const b = from + dir * step;
      if (!pos(b)) return { v: bis(a, b, true), tag: tag('num') };
      a = b; step *= 4;
    }
    return { v: dir * Infinity, tag: { k: -1, r: 'inf' } };
  };
  const out = [];
  for (const iv of I || [ALL()]) {
    const p = Math.max(iv.lo, w0), q = Math.min(iv.hi, w1);
    if (!(q > p)) continue;
    const openLo = iv.lo < w0, openHi = iv.hi > w1;
    const S = samplePoints(p, q, !openLo, !openHi, win.kf || 1, win.m);
    let start = null, startTag = null, prevS = S[0], prevP = pos(S[0]);
    if (prevP) {
      start = p; startTag = iv.tl;
      if (openLo) { const e = march(p, -1); start = e.v; startTag = e.tag; }
    }
    for (let i = 1; i < S.length; i++) {
      const sv = S[i], ps = pos(sv);
      if (ps !== prevP) {
        const r = bis(prevS, sv, prevP);
        if (ps) { start = r; startTag = tag('num'); }
        else { out.push({ lo: start, hi: r, tl: startTag, th: tag('num') }); start = null; }
      }
      prevS = sv; prevP = ps;
    }
    if (start !== null) {
      let hi = q, th = iv.th;
      if (openHi) { const e = march(q, 1); hi = e.v; th = e.tag; }
      out.push({ lo: start, hi, tl: startTag, th });
    }
  }
  return out;
}

// pontos de amostragem em [p, q]: uniformes numa parte pequena; numa parte enorme (janela de uma
// região ilimitada), mais juntos perto da ponta verdadeira ou do centro da região (escala sinh)
function samplePoints(p, q, realLo, realHi, kf, m) {
  const span = q - p;
  let S;
  if (span <= 60 * kf) {
    const N = 240;
    S = Array.from({ length: N + 1 }, (_, i) => p + (span * i) / N);
  } else {
    const N = 420, k = 0.05 * kf;
    const a = realLo && !realHi ? p : realHi && !realLo ? q : Math.min(q, Math.max(p, Number.isFinite(m) ? m : 0.5 * (p + q)));
    const u0 = Math.asinh((p - a) / k), u1 = Math.asinh((q - a) / k);
    S = Array.from({ length: N + 1 }, (_, i) => a + k * Math.sinh(u0 + ((u1 - u0) * i) / N));
    S[0] = p; S[N] = q;
  }
  // pontos colados às pontas: fatias muito finas junto à fronteira de outra condição
  const e = 1e-9 * Math.max(1, Math.abs(p), Math.abs(q));
  if (realLo && S[1] - S[0] > 4 * e) S.splice(1, 0, p + e);
  if (realHi && S[S.length - 1] - S[S.length - 2] > 4 * e) S.splice(S.length - 1, 0, q - e);
  return S;
}

function intersect(A, B) {
  const out = [];
  let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    const a = A[i], b = B[j];
    const lo = a.lo >= b.lo ? a : b, hi = a.hi <= b.hi ? a : b;
    const L = lo.lo, H = hi.hi;
    const ok = H > L && (!Number.isFinite(H - L) || H - L > 1e-15 * (Math.abs(L) + Math.abs(H)));
    if (ok) out.push({ lo: L, hi: H, tl: lo.tl, th: hi.th });
    if (a.hi < b.hi) i++; else j++;
  }
  return out;
}

export function sliceAt(R, t, swap, win) {
  let I = [ALL()];
  // primeiro as condições exatas (polinomiais em s); as numéricas procuram só no que sobra
  for (const c of R.order[swap ? 1 : 0]) {
    I = intersect(I, consSet(c, t, swap, win, I));
    if (!I.length) break;
  }
  return I;
}

// janela de procura em s (para as condições sem forma fechada)
function sWindow(R, swap) {
  const b = R.box;
  if (!b) return [-10, 10];
  const lo = swap ? b.x0 : b.y0, hi = swap ? b.x1 : b.y1;
  const inf0 = swap ? b.touch.l : b.touch.b, inf1 = swap ? b.touch.r : b.touch.t;
  const pad = 0.25 * (hi - lo) + 2 * b.h;
  const w = [inf0 ? -10 * b.L : lo - pad, inf1 ? 10 * b.L : hi + pad];
  w.kf = b.L1 || 1; // escala característica da região
  w.m = 0.5 * (lo + hi);
  return w;
}

// ------------------------------------------------------- extensão em t --
// [T0, T1] onde as fatias não são vazias (±∞ se ilimitada)
export function tExtent(R, swap) {
  const key = 'ext' + swap;
  if (R.cache.has(key)) return R.cache.get(key);
  const b = R.box;
  let out;
  if (!b) out = null;
  else {
    const win = sWindow(R, swap);
    const nonEmpty = (t) => sliceAt(R, t, swap, win).length > 0;
    const lo = swap ? b.y0 : b.x0, hi = swap ? b.y1 : b.x1;
    const inf0 = swap ? b.touch.b : b.touch.l, inf1 = swap ? b.touch.t : b.touch.r;
    const refine = (inside, outside) => {
      let a = inside, c = outside;
      for (let i = 0; i < 80; i++) { const m = 0.5 * (a + c); if (nonEmpty(m)) a = m; else c = m; }
      return a;
    };
    let T0 = -Infinity, T1 = Infinity;
    // a grelha da caixa pode não chegar ao bordo de uma região ilimitada (y > x²: só toca em cima),
    // por isso testa-se também um ponto muito afastado
    const far = 1e3 * Math.max(Math.abs(lo), Math.abs(hi), b.L, 1);
    const unb0 = inf0 || nonEmpty(lo - far), unb1 = inf1 || nonEmpty(hi + far);
    const walk = (from, dir) => {
      let inside = from, o = from + dir * b.h, k = 1;
      while (nonEmpty(o) && k < 60) { inside = o; o = from + dir * b.h * 2 ** k++; }
      return refine(inside, o);
    };
    if (!unb0) T0 = walk(lo, -1);
    if (!unb1) T1 = walk(hi, 1);
    out = { T0, T1, win, lo, hi };
  }
  R.cache.set(key, out);
  return out;
}

// ------------------------------------------------------ estrutura radial --
// partes acima (A₊) e abaixo (A₋) do eixo s = c, em raios; e a sua união
function radial(ivs, c) {
  const Ap = [], Am = [];
  for (const iv of ivs) {
    if (iv.hi > c) Ap.push({ r: Math.max(iv.lo, c) - c, R: iv.hi - c, tr: iv.lo > c ? { e: 'lo', tag: iv.tl, s: iv.lo } : { e: 'axis' }, tR: { e: 'hi', tag: iv.th, s: iv.hi }, side: '+' });
    if (iv.lo < c) Am.push({ r: c - Math.min(iv.hi, c), R: c - iv.lo, tr: iv.hi < c ? { e: 'hi', tag: iv.th, s: iv.hi } : { e: 'axis' }, tR: { e: 'lo', tag: iv.tl, s: iv.lo }, side: '-' });
  }
  Am.reverse(); // por raio crescente
  return { Ap, Am };
}
// união por raio crescente; em empates (regiões simétricas) fica a parte de cima
function union(list) {
  const tol = (v) => 1e-11 * (1 + Math.abs(v));
  const L = [...list].sort((p, q) => (Math.abs(p.r - q.r) <= tol(p.r) ? (p.side === q.side ? 0 : p.side === '+' ? -1 : 1) : p.r - q.r));
  const out = [];
  for (const iv of L) {
    const last = out[out.length - 1];
    if (last && iv.r <= last.R + tol(last.R)) { if (iv.R > last.R + tol(last.R)) { last.R = iv.R; last.tR = iv.tR; } }
    else out.push({ ...iv });
  }
  return out;
}
const sq = (L) => L.reduce((s, q) => s + q.R * q.R - q.r * q.r, 0);

// assinatura da estrutura numa fatia (muda nos pontos de quebra)
function signature(ivs, c) {
  const tg = (t) => (t ? t.k + t.r : 'x');
  const side = (v) => (v > c ? '>' : '<');
  let s = ivs.map((iv) => tg(iv.tl) + side(iv.lo) + tg(iv.th) + side(iv.hi)).join('|');
  const { Ap, Am } = radial(ivs, c);
  const U = union([...Ap.map((q) => ({ ...q, side: '+' })), ...Am.map((q) => ({ ...q, side: '-' }))]);
  s += '#' + U.map((q) => (q.tr.e === 'axis' ? 'a' : tg(q.tr.tag) + q.tr.e) + ':' + tg(q.tR.tag) + q.tR.e).join(',');
  return s;
}

// pontos de quebra em [t0, t1] (amostragem + bissecção da assinatura)
function findBreaks(R, swap, c, t0, t1, win) {
  const N = 480;
  const sig = (t) => signature(sliceAt(R, t, swap, win), c);
  const br = [];
  let pt = t0, ps = sig(t0 + (t1 - t0) * 1e-9);
  for (let i = 1; i <= N; i++) {
    // grelha desfasada (não cai em pontos "especiais" como t = 0)
    const t = i === N ? t1 - (t1 - t0) * 1e-9 : t0 + ((t1 - t0) * (i - 0.381966)) / N;
    const s = sig(t);
    if (s !== ps) {
      let a = pt, b = t;
      for (let it = 0; it < 70; it++) { const m = 0.5 * (a + b); if (sig(m) === ps) a = m; else b = m; }
      br.push(0.5 * (a + b));
    }
    pt = t; ps = s;
  }
  return br;
}

// ----------------------------------------------------------- métricas --
//  axis 'x': eixo y = c (cortes verticais); 'y': eixo x = c (cortes horizontais)
export function regionMetrics(R, { axis, c = 0, theta }) {
  const swap = axis === 'y';
  const out = { volume: NaN, area: NaN, warnings: [], swap, improperV: null, improperA: null, empty: false };
  const ext = tExtent(R, swap);
  if (!ext) { out.empty = true; out.warnings.push('A região está vazia (nenhum ponto satisfaz todas as condições).'); return out; }
  const { T0, T1, win } = ext;
  const scale = Math.max(1, Math.abs(ext.hi - ext.lo));
  const m = Math.max(0, 2 * (theta - Math.PI));
  // pontos de quebra (na parte finita; nas caudas infinitas a estrutura fica fixa)
  const f0 = Number.isFinite(T0) ? T0 : Math.min(ext.lo, Number.isFinite(T1) ? T1 : ext.hi) - 10 * scale;
  const f1 = Number.isFinite(T1) ? T1 : Math.max(ext.hi, f0) + 10 * scale;
  const tolB = 1e-9 * scale;
  const breaks = findBreaks(R, swap, c, f0, f1, win).filter((t, i, arr) =>
    !(Math.abs(t - T0) < tolB || Math.abs(t - T1) < tolB || (i > 0 && t - arr[i - 1] < tolB)));
  out.T0 = T0; out.T1 = T1; out.breaks = breaks;
  const at = (t) => sliceAt(R, t, swap, win);
  const vol = (t) => {
    const ivs = at(t);
    if (ivs.some((iv) => !Number.isFinite(iv.lo) || !Number.isFinite(iv.hi))) return Infinity;
    const { Ap, Am } = radial(ivs, c);
    let v = ((theta - m) / 2) * (sq(Ap) + sq(Am));
    if (m > 0) v += (m / 2) * sq(union([...Ap, ...Am]));
    return v;
  };
  // fatias ilimitadas em s → volume infinito
  const probe = at(0.5 * (f0 + f1));
  if (probe.some((iv) => !Number.isFinite(iv.lo) || !Number.isFinite(iv.hi))) {
    out.volume = Infinity; out.area = Infinity; out.unboundedSlices = true;
    out.improperV = { divergent: true, improper: true, ends: [] };
    out.improperA = { divergent: true, improper: true, ends: [] };
    return out;
  }
  const IV = improper(vol, T0, T1, breaks, scale);
  out.volume = IV.value;
  out.improperV = IV;

  // área: fronteira original (L) e da união dobrada (L∪)
  const piecePts = [T0, ...breaks, T1];
  const deriv = (tag, t, s) => {
    const cc = R.cons[tag.k];
    if (!cc) return 0;
    const [x, y] = swap ? [s, t] : [t, s];
    const ht = swap ? cc.gy(x, y) : cc.gx(x, y), hs = swap ? cc.gx(x, y) : cc.gy(x, y);
    return -ht / hs;
  };
  const lineInt = (folded) => {
    let total = 0;
    const infoAll = { divergent: false, improper: false, ends: [] };
    for (let p = 0; p < piecePts.length - 1; p++) {
      const a = piecePts[p], b = piecePts[p + 1];
      const tm = Number.isFinite(a) && Number.isFinite(b) ? 0.5 * (a + b) : Number.isFinite(a) ? a + scale : Number.isFinite(b) ? b - scale : 0;
      const ivs0 = at(tm);
      // quantas extremidades e quais (pela ordem)
      const nEnds = folded ? union(radial(ivs0, c).Ap.concat(radial(ivs0, c).Am)).length * 2 : ivs0.length * 2;
      for (let j = 0; j < nEnds; j++) {
        const g = (t) => {
          const ivs = at(t);
          let s, tag, rho;
          if (folded) {
            const { Ap, Am } = radial(ivs, c);
            const U = union([...Ap, ...Am]);
            const q = U[j >> 1];
            if (!q) return 0;
            const end = j & 1 ? q.tR : q.tr;
            if (end.e === 'axis') return 0;
            rho = j & 1 ? q.R : q.r;
            s = end.s;
            tag = end.tag;
          } else {
            const iv = ivs[j >> 1];
            if (!iv) return 0;
            s = j & 1 ? iv.hi : iv.lo;
            tag = j & 1 ? iv.th : iv.tl;
            rho = Math.abs(s - c);
          }
          if (!Number.isFinite(s)) return Infinity;
          const d = deriv(tag, t, s);
          return rho * Math.sqrt(1 + d * d);
        };
        const r = improper(g, a, b, [], scale);
        if (r.improper) { infoAll.improper = true; infoAll.ends.push(...r.ends); }
        if (r.divergent) { infoAll.divergent = true; return { value: Infinity, ...infoAll }; }
        total += r.value;
      }
    }
    // paredes verticais (saltos da fatia) nas quebras e nas pontas
    const F = (s) => ((s - c) * Math.abs(s - c)) / 2;
    const setAt = (t) => {
      if (!Number.isFinite(t)) return [];
      const ivs = at(t);
      if (!folded) return ivs.map((iv) => [iv.lo, iv.hi]);
      const { Ap, Am } = radial(ivs, c);
      return union([...Ap, ...Am]).map((q) => [q.r, q.R]);
    };
    for (const tb of piecePts) {
      if (!Number.isFinite(tb)) continue;
      for (const [lo, hi] of jumps(setAt, tb, scale)) total += folded ? (hi * hi - lo * lo) / 2 : F(hi) - F(lo);
    }
    return { value: total, ...infoAll };
  };
  const LR = lineInt(false);
  const LU = m > 0 ? lineInt(true) : { value: 0 };
  out.area = (theta - m) * LR.value + m * LU.value;
  out.improperA = LR.divergent || LU.divergent ? { ...LR, divergent: true } : LR;
  if (!Number.isFinite(out.area)) out.area = Infinity;
  return out;
}

// saltos verticais da fatia em t = tb: partes da diferença simétrica que não desaparecem quando d → 0
function jumps(setAt, tb, scale) {
  const d1 = 1e-7 * scale, d2 = 1e-10 * scale;
  const S1 = symDiff(setAt(tb - d1), setAt(tb + d1));
  const S2 = symDiff(setAt(tb - d2), setAt(tb + d2));
  return S2.filter(([a, b]) => {
    const len = b - a;
    if (len < 1e-12 * scale) return false;
    // comprimento comparável a d1 (do mesmo sítio)
    const m = S1.find(([p, q]) => q >= a && p <= b);
    return m && len > 0.5 * (m[1] - m[0]);
  });
}

// diferença simétrica de duas uniões de intervalos (listas ordenadas e disjuntas)
function symDiff(A, B) {
  const ev = [];
  for (const [a, b] of A) { ev.push([a, 1, 0], [b, -1, 0]); }
  for (const [a, b] of B) { ev.push([a, 0, 1], [b, 0, -1]); }
  ev.sort((p, q) => p[0] - q[0]);
  let ca = 0, cb = 0, last = null;
  const out = [];
  for (const [x, da, db] of ev) {
    const inside = (ca > 0) !== (cb > 0);
    if (inside && last !== null && x - last > 1e-12) out.push([last, x]);
    ca += da; cb += db;
    last = x;
  }
  return out;
}

// -------------------------------------------------------- geometria --
// Fronteira e faixas da região (cortes verticais), dentro de uma janela de desenho.
//  devolve { chains: [{pts:[[x,y]…], strict}], strips: [{lo:[[x,y]…], hi:[[x,y]…]}], x0, x1, y0, y1 }
export function regionShape(R, opts = {}) {
  const { x0, x1, y0, y1, n = 360 } = opts;
  const key = ['shape', x0, x1, y0, y1, n].join('|');
  if (R.cache.has(key)) return R.cache.get(key);
  const out = regionShape0(R, x0, x1, y0, y1, n);
  if (R.cache.size > 60) for (const k of [...R.cache.keys()]) if (k.startsWith('shape|')) R.cache.delete(k);
  R.cache.set(key, out);
  return out;
}
function regionShape0(R, x0, x1, y0, y1, n) {
  const ext = tExtent(R, false);
  if (!ext) return null;
  const win = ext.win;
  const A = Math.max(ext.T0, x0), B = Math.min(ext.T1, x1);
  if (!(B > A)) return null;
  const breaks = findBreaks(R, false, -1e300, A, B, win).filter((t) => t > A && t < B);
  const pts = [A, ...breaks, B];
  const total = B - A;
  const chains = [], strips = [];
  const clampY = (v) => Math.max(y0, Math.min(y1, v));
  const strict = (tag) => !!(tag && R.cons[tag.k] && R.cons[tag.k].strict);
  for (let p = 0; p < pts.length - 1; p++) {
    const a = pts[p], b = pts[p + 1];
    const M = Math.max(16, Math.round((n * (b - a)) / total));
    const ts = [];
    for (let i = 0; i <= M; i++) ts.push(a + ((b - a) * (1 - Math.cos((Math.PI * i) / M))) / 2);
    ts[0] = a + (b - a) * 1e-10; ts[M] = b - (b - a) * 1e-10;
    const sl = ts.map((t) => sliceAt(R, t, false, win));
    const cnt = sl[Math.floor(M / 2)].length;
    for (let j = 0; j < cnt; j++) {
      const lo = [], hi = [];
      for (let i = 0; i <= M; i++) {
        const iv = sl[i][j];
        if (!iv) continue;
        lo.push([ts[i], clampY(iv.lo)]);
        hi.push([ts[i], clampY(iv.hi)]);
      }
      if (lo.length < 2) continue;
      const mid = sl[Math.floor(M / 2)][j];
      chains.push({ pts: lo, strict: strict(mid.tl), clipped: !Number.isFinite(mid.lo) || mid.lo < y0, side: 'lo' });
      chains.push({ pts: hi, strict: strict(mid.th), clipped: !Number.isFinite(mid.hi) || mid.hi > y1, side: 'hi' });
      strips.push({ lo, hi });
    }
  }
  // paredes verticais nas quebras e nas pontas
  for (const tb of pts) {
    const setAt = (t) => (t < A || t > B ? [] : sliceAt(R, t, false, win).map((iv) => [clampY(iv.lo), clampY(iv.hi)]));
    const tagFor = () => {
      // condição responsável pela parede: a que é (quase) nula em t = tb
      let best = null, bv = Infinity;
      for (const c of R.cons) {
        const v = Math.abs(c.fn(tb, 0.5 * (y0 + y1)));
        if (v < bv) { bv = v; best = c; }
      }
      return best;
    };
    for (const [lo, hi] of jumps(setAt, tb, Math.max(1, total))) {
      if (hi - lo < 1e-9) continue;
      const c = tagFor();
      chains.push({ pts: [[tb, lo], [tb, hi]], strict: !!(c && c.strict), wall: true, side: 'wall' });
    }
  }
  return { chains, strips, x0: A, x1: B };
}

// janela de desenho (ilimitada → truncada): a parte da região perto da sua zona "interessante"
export function displayBox(R) {
  if (R.cache.has('disp')) return R.cache.get('disp');
  const ex = tExtent(R, false), ey = tExtent(R, true);
  let out = null;
  if (ex && ey) {
    const Lw = Math.max(6, 8 * (R.box.L1 || 1));
    const core = R.box.core || R.box;
    const trunc = { x0: !Number.isFinite(ex.T0), x1: !Number.isFinite(ex.T1), y0: !Number.isFinite(ey.T0), y1: !Number.isFinite(ey.T1) };
    // m: centro do núcleo da região; uma ponta finita muito longe dele (p. ex. y > e^x, que em
    // vírgula flutuante "acaba" em x ≈ 709) não serve para enquadrar: usa-se o núcleo
    const win = (T0, T1, m, k0, k1) => {
      if (Number.isFinite(T0) && Number.isFinite(T1)) return [T0, T1];
      const far = (T) => Math.abs(T - m) > 4 * Lw;
      if (Number.isFinite(T0) && !far(T0)) return [T0, T0 + Lw];
      if (Number.isFinite(T1) && !far(T1)) return [T1 - Lw, T1];
      trunc[k0] = trunc[k1] = true;
      return [m - Lw / 2, m + Lw / 2];
    };
    let [x0, x1] = win(ex.T0, ex.T1, 0.5 * (core.x0 + core.x1), 'x0', 'x1');
    let [y0, y1] = win(ey.T0, ey.T1, 0.5 * (core.y0 + core.y1), 'y0', 'y1');
    const truncated = trunc.x0 || trunc.x1 || trunc.y0 || trunc.y1;
    if (truncated) {
      // aperta a caixa à parte da região que está dentro da janela
      const N = 200;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let i = 0; i <= N; i++) {
        const x = x0 + ((x1 - x0) * i) / N;
        for (let j = 0; j <= N; j++) {
          const y = y0 + ((y1 - y0) * j) / N;
          if (!R.inside(x, y)) continue;
          if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y;
        }
      }
      if (a0 <= a1) {
        const dx = (x1 - x0) / N, dy = (y1 - y0) / N;
        if (trunc.x0 || trunc.x1) { x0 = Math.max(x0, a0 - dx); x1 = Math.min(x1, a1 + dx); }
        if (trunc.y0 || trunc.y1) { y0 = Math.max(y0, b0 - dy); y1 = Math.min(y1, b1 + dy); }
      }
    }
    out = { x0, x1, y0, y1, trunc, truncated };
  }
  R.cache.set('disp', out);
  return out;
}

export const regionTAU = TAU;

// Paredes (segmentos perpendiculares ao eixo) da fronteira, para o painel de integração:
//  folded: em raios (união dobrada em torno de s = c); senão em s. → [{ t, lo, hi }]
export function regionWalls(R, swap, c, folded, T0, T1, breaks) {
  const ext = tExtent(R, swap);
  if (!ext) return [];
  const scale = Math.max(1, Math.abs(ext.hi - ext.lo));
  const setAt = (t) => {
    if (!Number.isFinite(t)) return [];
    const ivs = sliceAt(R, t, swap, ext.win);
    if (!folded) return ivs.map((iv) => [iv.lo, iv.hi]);
    const { Ap, Am } = radial(ivs, c);
    return union([...Ap, ...Am]).map((q) => [q.r, q.R]);
  };
  const out = [];
  for (const tb of [T0, ...breaks, T1]) {
    if (!Number.isFinite(tb)) continue;
    for (const [lo, hi] of jumps(setAt, tb, scale)) out.push({ t: tb, lo, hi });
  }
  return out;
}
