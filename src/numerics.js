// =============================================================================
//  Cálculo numérico: integração adaptativa (Gauss–Kronrod 7-15), zeros,
//  volume e área lateral do sólido de revolução, integrais impróprios,
//  e reconhecimento de múltiplos racionais de π.
// =============================================================================

const TAU = Math.PI * 2;

const XGK = [
  0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.586087235467691130294144845693013, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0,
];
const WGK = [
  0.022935322010529224963732008058970, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.169004726639267902826583426598550, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714,
];
const WG = [
  0.129484966168869693270611432679082, 0.279705391489276667901467771423780,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327,
];

function gk15(f, a, b) {
  const c = 0.5 * (a + b), h = 0.5 * (b - a);
  const fc = f(c);
  let k = fc * WGK[7], g = fc * WG[3];
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j];
    const s = f(c - dx) + f(c + dx);
    k += WGK[j] * s;
    if (j & 1) g += WG[(j - 1) >> 1] * s;
  }
  return { v: k * h, e: Math.abs((k - g) * h) };
}

export function integrate(f, a, b, { breaks = [], relTol = 1e-12, absTol = 1e-15, maxIter = 1500 } = {}) {
  if (!(b > a)) return { value: 0, error: 0 };
  const pts = [a];
  for (const x of [...breaks].sort((p, q) => p - q)) {
    if (x > a && x < b && x - pts[pts.length - 1] > 1e-12 * (b - a)) pts.push(x);
  }
  if (b - pts[pts.length - 1] <= 1e-12 * (b - a) && pts.length > 1) pts.pop();
  pts.push(b);
  const segs = [];
  let total = 0, err = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const r = gk15(f, pts[i], pts[i + 1]);
    segs.push({ a: pts[i], b: pts[i + 1], v: r.v, e: r.e });
    total += r.v; err += r.e;
  }
  let it = 0;
  while (err > Math.max(absTol, relTol * Math.abs(total)) && it < maxIter) {
    let k = 0;
    for (let i = 1; i < segs.length; i++) if (segs[i].e > segs[k].e) k = i;
    const s = segs[k];
    const m = 0.5 * (s.a + s.b);
    if (!(m > s.a && m < s.b)) break;
    const L = gk15(f, s.a, m), R = gk15(f, m, s.b);
    segs[k] = { a: s.a, b: m, v: L.v, e: L.e };
    segs.push({ a: m, b: s.b, v: R.v, e: R.e });
    total += L.v + R.v - s.v;
    err += L.e + R.e - s.e;
    it++;
  }
  total = 0; err = 0;
  for (const s of segs) { total += s.v; err += s.e; }
  return { value: total, error: err, iterations: it };
}

// ------------------------------------------------------------ zeros/domínio --

function bisectSign(f, lo, hi, flo) {
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= lo || mid >= hi) break;
    const fm = f(mid);
    if (!Number.isFinite(fm)) break;
    if (fm === 0) return mid;
    if (flo * fm < 0) hi = mid; else { lo = mid; flo = fm; }
  }
  return 0.5 * (lo + hi);
}

export function findRoots(f, a, b, n = 600) {
  const out = [];
  let x0 = a, y0 = f(a), yPrev = NaN;
  for (let i = 1; i <= n; i++) {
    const x1 = a + ((b - a) * i) / n, y1 = f(x1);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      // um zero exato conta, mas numa sequência de zeros (f ≡ 0, ou e^(−x²) que dá 0 por underflow) só as pontas
      if (y0 === 0 && i > 1) { if (yPrev !== 0 || y1 !== 0) out.push(x0); }
      else if (y0 * y1 < 0) out.push(bisectSign(f, x0, x1, y0));
    }
    yPrev = y0; x0 = x1; y0 = y1;
  }
  return out.filter((x) => x > a && x < b);
}

export function findDomainEdges(f, a, b, n = 600) {
  const out = [];
  let x0 = a, ok0 = Number.isFinite(f(a));
  for (let i = 1; i <= n; i++) {
    const x1 = a + ((b - a) * i) / n, ok1 = Number.isFinite(f(x1));
    if (ok0 !== ok1) {
      let lo = x0, hi = x1;
      for (let k = 0; k < 60; k++) {
        const m = 0.5 * (lo + hi);
        if (Number.isFinite(f(m)) === ok0) lo = m; else hi = m;
      }
      out.push(0.5 * (lo + hi));
    }
    x0 = x1; ok0 = ok1;
  }
  return out;
}

// Diagnóstico da função no intervalo
export function analyze(f, a, b, n = 1200) {
  let bad = 0, inf = 0;
  const abs = [];
  for (let i = 0; i <= n; i++) {
    const y = f(a + ((b - a) * i) / n);
    if (Number.isFinite(y)) abs.push(Math.abs(y));
    else { bad++; if (y === Infinity || y === -Infinity) inf++; }
  }
  abs.sort((p, q) => p - q);
  const median = abs.length ? abs[abs.length >> 1] : 0;
  const max = abs.length ? abs[abs.length - 1] : 0;
  return {
    allBad: abs.length === 0,
    someBad: bad > 0,
    infinite: inf > 0,
    spike: abs.length > 0 && max > 1e3 * Math.max(1, median),
    max, median,
  };
}

const safe = (f) => (x) => { const y = f(x); return Number.isFinite(y) ? y : 0; };
const notConverged = (r) => !Number.isFinite(r.value) || r.error > 1e-6 * Math.max(1, Math.abs(r.value));
const uniqSorted = (arr) => [...new Set(arr.map((v) => +v.toPrecision(15)))].sort((p, q) => p - q);

// ------------------------------------------------------------- frações de π --

function bestRational(x, maxQ) {
  let a0 = Math.floor(x);
  let p0 = 1, q0 = 0, p1 = a0, q1 = 1, r = x - a0;
  for (let it = 0; it < 40 && r > 1e-15; it++) {
    const inv = 1 / r;
    const ai = Math.floor(inv);
    r = inv - ai;
    const p2 = ai * p1 + p0, q2 = ai * q1 + q0;
    if (q2 > maxQ) break;
    p0 = p1; q0 = q1; p1 = p2; q1 = q2;
  }
  return [p1, q1];
}

// v ≈ (p/q)·π ?  Devolve {p, q} ou null.
export function piFraction(v, maxQ = 1000) {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return null;
  const k = v / Math.PI;
  const [p, q] = bestRational(k, maxQ);
  if (q < 1 || Math.abs(p) > 1e6 || p === 0) return null;
  if (Math.abs(k - p / q) <= 1e-10 * Math.max(1, Math.abs(k))) return { p, q };
  return null;
}

export function formatPiFraction(fr) {
  if (!fr) return '';
  const { p, q } = fr;
  const sign = p < 0 ? '−' : '';
  const ap = Math.abs(p);
  const top = (ap === 1 ? '' : ap) + 'π';
  return sign + (q === 1 ? top : `${top}/${q}`);
}

// ---------------------------------------------- região varrida (eixo Oz) --

// ------------------------------------------------------------------ métricas --
//  Região R = { a ≤ x ≤ b, y entre 0 e f(x) } (entre o gráfico e o eixo Ox)
//  roda um ângulo θ em torno da reta y = c (eixo 'x') ou x = c (eixo 'y').

export function computeMetrics({ f, df, a, b, axis, theta, c = 0, surface = false }) {
  const out = {
    axis, theta, a, b, c, surface,
    volume: NaN, area: NaN, areaKind: 'lateral',
    method: '', straddle: false, flat: false, exact: true,
    warnings: [], fracV: null, fracA: null,
  };
  if (!(b > a)) { out.warnings.push('O limite inferior a tem de ser menor do que o superior b.'); return out; }
  const infA = a === -Infinity, infB = b === Infinity;
  const A0 = infA ? Math.min(-10, b - 10) : a, B0 = infB ? Math.max(10, a + 10) : b;
  const info = analyze(f, A0, B0);
  if (info.allBad) { out.warnings.push('A função não está definida em nenhum ponto de [a, b].'); return out; }
  if (info.someBad) out.warnings.push('f não está definida em todo o intervalo [a, b]; só a parte onde está definida gera sólido.');

  const F = safe(f), DF = safe(df);
  const roots = findRoots(f, A0, B0);
  const edges = findDomainEdges(f, A0, B0);
  const breaks = uniqSorted([...roots, ...edges]);
  const m = Math.max(0, 2 * (theta - Math.PI)); // medida angular onde as partes acima e abaixo do eixo se sobrepõem
  // integral em [a, b] (impróprio se a ou b infinitos, ou com assíntotas)
  const integ = (g, br) => {
    if (infA || infB || info.infinite || info.spike) return improper(g, a, b, br, Math.max(1, Math.abs(B0 - A0)));
    const I = integrate(g, a, b, { breaks: br });
    return { value: I.value, divergent: false, improper: false };
  };

  if (axis === 'x') {
    out.method = c === 0 ? 'discos' : 'anilhas';
    // fatia [min(0, f), max(0, f)] → coroas em torno de y = c
    const g = (x) => {
      const y = F(x);
      const lo = Math.min(0, y), hi = Math.max(0, y);
      let P = 0, M = 0, U = 0;
      if (hi > c) { const r = Math.max(lo, c) - c, R = hi - c; P = R * R - r * r; }
      if (lo < c) { const r = c - Math.min(hi, c), R = c - lo; M = R * R - r * r; }
      // união: as duas coroas partem do eixo (r = 0) só se a fatia contiver c
      U = lo < c && hi > c ? Math.max(P, M) : P + M;
      return ((theta - m) / 2) * (P + M) + (m / 2) * U;
    };
    const br = uniqSorted([...breaks, ...findRoots((x) => F(x) - c, A0, B0)]);
    if (c !== 0 && lo0(F, A0, B0, c)) out.straddle = true;
    const IV = integ(g, br);
    out.volume = IV.value; out.improperV = IV;
    const J = integ((x) => { const y = F(x), s = DF(x); return Math.abs(y - c) * Math.sqrt(1 + s * s); }, br);
    out.area = theta * J.value; out.improperA = J;
  } else {
    out.method = 'cascas';
    // translação: u = x − c
    const Fc = (u) => F(u + c), DFc = (u) => DF(u + c);
    const a1 = a - c, b1 = b - c;
    const bc = breaks.map((x) => x - c);
    if (a1 >= 0 || b1 <= 0) {
      const br = uniqSorted([...bc, 0]);
      const I = improperOr(integ, (u) => Math.abs(u) * Math.abs(Fc(u)), a1, b1, br, infA || infB || info.infinite || info.spike);
      const J = improperOr(integ, (u) => { const s = DFc(u); return Math.abs(u) * Math.sqrt(1 + s * s); }, a1, b1, br, infA || infB || info.infinite || info.spike);
      out.volume = theta * I.value; out.improperV = I;
      out.area = theta * J.value; out.improperA = J;
    } else {
      // As partes à esquerda e à direita do eixo rodam sobre a mesma zona: volume da união.
      out.straddle = true;
      const R = Math.max(-a1, b1), rmid = Math.min(-a1, b1);
      const g = (r) => {
        const hasP = r <= b1, hasM = r <= -a1;
        const yp = hasP ? Fc(r) : 0, ym = hasM ? Fc(-r) : 0;
        const Lp = Math.abs(yp), Lm = Math.abs(ym);
        let U = Lp + Lm;
        if (hasP && hasM) U = yp * ym >= 0 ? Math.max(Lp, Lm) : Lp + Lm;
        return r * ((theta - m) * (Lp + Lm) + m * U);
      };
      const rb = [rmid];
      for (const x of bc) rb.push(Math.abs(x));
      const diff = (r) => Fc(r) - Fc(-r);
      if (Number.isFinite(rmid)) for (const r of findRoots(diff, 0, rmid, 400)) rb.push(r);
      const h = (r) => {
        const hasP = r <= b1, hasM = r <= -a1;
        const sp = hasP ? Math.sqrt(1 + DFc(r) ** 2) : 0;
        const sm = hasM ? Math.sqrt(1 + DFc(-r) ** 2) : 0;
        let same = 0;
        if (hasP && hasM) { const u = Fc(r), w = Fc(-r); if (Math.abs(u - w) <= 1e-9 * (1 + Math.abs(u))) same = 1; }
        return r * (theta * (sp + sm) - m * same * sp);
      };
      const sing = infA || infB || info.infinite || info.spike;
      const IV = sing ? improper(g, 0, R, uniqSorted(rb), Math.max(1, R)) : { value: integrate(g, 0, R, { breaks: uniqSorted(rb) }).value };
      const IA = sing ? improper(h, 0, R, uniqSorted(rb), Math.max(1, R)) : { value: integrate(h, 0, R, { breaks: uniqSorted(rb), maxIter: 600 }).value };
      out.volume = IV.value; out.improperV = IV;
      out.area = IA.value; out.improperA = IA;
    }
  }
  if (out.improperV && out.improperV.divergent) { out.volume = Infinity; out.divergentV = true; }
  if (out.improperA && out.improperA.divergent) { out.area = Infinity; out.divergentA = true; }
  if (!Number.isFinite(out.volume) && !Number.isNaN(out.volume)) { out.volume = Infinity; out.divergentV = true; }
  if (!Number.isFinite(out.area) && !Number.isNaN(out.area)) { out.area = Infinity; out.divergentA = true; }
  if (out.volume > 0 && Number.isFinite(out.volume)) out.fracV = out.warnings.length ? null : piFraction(out.volume);
  if (out.area > 0 && Number.isFinite(out.area) && out.exact) out.fracA = out.warnings.length ? null : piFraction(out.area);
  return out;
}

function improperOr(integ, g, a, b, br, sing) {
  if (sing || !Number.isFinite(a) || !Number.isFinite(b)) return improper(g, a, b, br, Math.max(1, Number.isFinite(b - a) ? b - a : 10));
  return { value: integrate(g, a, b, { breaks: br }).value, divergent: false, improper: false };
}
// a fatia [min(0,f), max(0,f)] contém c em algum ponto?
function lo0(F, a, b, c) {
  for (let i = 0; i <= 200; i++) {
    const y = F(a + ((b - a) * i) / 200);
    if (Math.min(0, y) < c && Math.max(0, y) > c) return true;
  }
  return false;
}

// Integral impróprio de g em [a, b] (a, b podem ser ±∞; g pode explodir nas pontas):
//  {value, divergent, improper, ends: [{at, p}]}, com p o expoente de g ~ |t|^p (∞) ou |t − t*|^p
function growthAt(g, at, dir, inf, w = 1) {
  const vals = [];
  for (let k = 3; k <= 9; k++) {
    const d = inf ? Math.pow(10, k) : w * Math.pow(10, -k);
    const t = inf ? dir * d : at + dir * d;
    vals.push([d, Math.abs(g(t))]);
  }
  const fin = vals.filter((q) => Number.isFinite(q[1]) && q[1] > 0);
  if (fin.length < 3) return { p: NaN, zero: vals.every((q) => q[1] === 0), vals };
  const [d1, v1] = fin[fin.length - 2], [d2, v2] = fin[fin.length - 1];
  return { p: Math.log(v2 / v1) / Math.log(d2 / d1), zero: false, vals };
}
function cosInt(g, a, b) {
  const w = b - a;
  return integrate((u) => { const t = a + (w * (1 - Math.cos(Math.PI * u))) / 2; const v = g(t); return Number.isFinite(v) ? v * ((w * Math.PI) / 2) * Math.sin(Math.PI * u) : v; }, 0, 1, { relTol: 1e-11, maxIter: 800 });
}
export function improper(g, T0, T1, breaks = [], scale = 1) {
  const pts = [T0, ...breaks.filter((b) => b > T0 && b < T1), T1];
  let total = 0;
  const info = { divergent: false, improper: false, ends: [] };
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i], b = pts[i + 1];
    if (a === -Infinity || b === Infinity) {
      info.improper = true;
      const K = a === -Infinity ? Math.min(b, 0) - 10 * scale : Math.max(a, 0) + 10 * scale;
      const dir = a === -Infinity ? -1 : 1;
      const gr = growthAt(g, 0, dir, true);
      info.ends.push({ at: dir * Infinity, p: gr.p, zero: gr.zero });
      if (!gr.zero && !(gr.p < -1.02)) { info.divergent = true; return { value: Infinity, ...info }; }
      const tail = integrate((u) => { if (u <= 0) return 0; const t = K / u; const v = g(dir * Math.abs(t)) * Math.abs(K) / (u * u); return Number.isFinite(v) ? v : 0; }, 0, 1, { relTol: 1e-10, maxIter: 600 }).value;
      total += tail;
      if (a === -Infinity) a = -Math.abs(K); else b = Math.abs(K);
      if (!(b > a)) continue;
    }
    for (const [at, dir] of [[a, 1], [b, -1]]) {
      const v = g(at + dir * (b - a) * 1e-9);
      const mid = Math.abs(g(0.5 * (a + b)));
      if (!Number.isFinite(v) || Math.abs(v) > 1e6 * (1 + (Number.isFinite(mid) ? mid : 0))) {
        const gr = growthAt(g, at, dir, false, b - a);
        info.improper = true;
        info.ends.push({ at, p: gr.p });
        if (!(gr.p > -0.98)) { info.divergent = true; return { value: Infinity, ...info }; }
      }
    }
    total += cosInt(g, a, b).value;
  }
  return { value: total, ...info };
}

// ------------------------------------------------- limites por omissão --
// Escolhe [a, b] onde f está definida (ex.: raiz(4 - x^2) → [-2, 2], uma esfera)
export function defaultLimits(f) {
  const fin = (x) => Number.isFinite(f(x));
  const allFinite = (a, b) => { for (let i = 0; i <= 240; i++) if (!fin(a + ((b - a) * i) / 240)) return false; return true; };
  if (fin(0)) {
    const step = 0.01, lim = 10;
    let L = 0, R = 0;
    while (L > -lim && fin(L - step)) L -= step;
    while (R < lim && fin(R + step)) R += step;
    const refine = (inside, outside) => {
      let lo = inside, hi = outside;
      for (let k = 0; k < 50; k++) { const m = 0.5 * (lo + hi); if (fin(m)) lo = m; else hi = m; }
      return lo;
    };
    if (L > -lim) L = refine(L, L - step);
    if (R < lim) R = refine(R, R + step);
    const round = (v) => Math.round(v * 1e6) / 1e6;
    L = round(L); R = round(R);
    if (L > -lim && R < lim && R - L > 0.2 && allFinite(L, R)) return [L, R];
    if (R >= 2 && allFinite(Math.max(L, 0), 2)) return [Math.max(L, 0), 2];
  }
  for (const [a, b] of [[0, 2], [1, 3], [0.5, 2.5], [-1, 1], [2, 4], [-2, 0], [3, 5], [-3, -1], [5, 7], [10, 12]]) {
    if (allFinite(a, b)) return [a, b];
  }
  return [0, 2];
}
