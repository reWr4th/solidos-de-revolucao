// =============================================================================
//  Painel "integração passo a passo": monta o integral do volume e da área
//  para a função ou região geradora, com R (raio maior) e r (raio menor),
//  procura a primitiva (cas.js) e calcula-a nos limites, com valores exatos
//  quando possível. Integrais impróprios: limite e critério de convergência.
//  Cada resultado simbólico é confirmado numericamente; se não bater certo,
//  mostra-se só o valor numérico.
// =============================================================================

import * as C from './cas.js';
import { integrate, findRoots } from './numerics.js';
import { sliceAt, tExtent, regionWalls } from './region.js';

const TAU = Math.PI * 2;
let HT = (ast) => String(ast); // formatador (toHTML), definido pela aplicação
let FV = (v) => String(v); // formatador de números
export function setFormatters(html, num) { HT = html; FV = num; C.setFormatter(html); }

const hS = (S) => HT(C.toAST(S));
const exact = (v) => (Number.isFinite(v) ? C.recognize(v) : null);
const hNum = (v) => {
  if (v === Infinity) return '+∞';
  if (v === -Infinity) return '−∞';
  const r = exact(v);
  return r ? hS(r) : FV(v);
};
const approx = (v) => (Number.isFinite(v) ? (Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(4) : v.toFixed(4)).replace('-', '−') : '∞');
const intSym = (a, b, v, body) => `<span class="ig-int"><span class="ig-is">∫</span><span class="ig-lim"><sup>${b}</sup><sub>${a}</sub></span></span>${body} d${v}`;
const fact = (theta, half) => {
  // fator θ/2 (anilhas) ou θ (cascas, áreas), em forma bonita
  const k = half ? theta / 2 : theta;
  const r = exact(k);
  return r ? hS(r) : FV(k);
};
const thetaTxt = (theta) => hS(exact(theta) || C.num(theta));
const step = (n, title, body) => `<div class="ig-step"><span class="ig-n">${n}</span><div class="ig-b"><div class="ig-t">${title}</div>${body}</div></div>`;
const fl = (h) => `<div class="ig-f">${h}</div>`;
const note = (h) => `<div class="ig-note">${h}</div>`;

// integral definido de um integrando simbólico em [a, b] (a, b podem ser ±∞)
// → { exactVal (soma), value, F, steps, improper: {...} } ou { value } só numérico
function definite(S, v, a, b) {
  const env = (t) => ({ [v]: t });
  const g = (t) => C.evalSum(S, env(t));
  let res = null;
  try { res = C.integrate(S, v); } catch (e) { res = null; }
  const finA = Number.isFinite(a), finB = Number.isFinite(b);
  const numVal = () => {
    if (finA && finB) return integrate(g, a, b, { relTol: 1e-11 }).value;
    return NaN;
  };
  if (!res) return { value: numVal(), F: null };
  const F = res.F;
  const at = (x) => {
    if (Number.isFinite(x)) {
      const ex = exact(x);
      if (ex) { try { return { S: C.substitute(F, v, ex) }; } catch (e) { /* segue */ } }
      return { n: C.evalSum(F, env(x)) };
    }
    const L = C.limitInf(F, v, x > 0 ? 1 : -1);
    if (!L) return { n: NaN };
    if (L.inf) return { inf: L.inf };
    return { S: L.value };
  };
  const A = at(a), B = at(b);
  const val = (q) => (q.S ? C.evalSum(q.S, {}) : q.inf ? q.inf * Infinity : q.n);
  const value = val(B) - val(A);
  // confirma: F′ ≈ integrando em pontos do intervalo
  const lo = finA ? a : (finB ? b - 10 : -5), hi = finB ? b : (finA ? a + 10 : 5);
  let ok = true;
  for (const u of [0.137, 0.42, 0.77]) {
    const t = lo + (hi - lo) * u, h = 1e-5 * Math.max(1, Math.abs(t));
    const d = (C.evalSum(F, env(t + h)) - C.evalSum(F, env(t - h))) / (2 * h);
    const gv = g(t);
    if (Number.isFinite(gv) && Number.isFinite(d) && Math.abs(d - gv) > 1e-5 * Math.max(1, Math.abs(gv))) ok = false;
  }
  if (!ok) return { value: numVal(), F: null };
  let exactVal = null;
  if (A.S && B.S) exactVal = C.sub(B.S, A.S);
  return { value, exactVal, F, steps: res.steps, A, B };
}

// texto de um passo de primitiva
function primitiveHTML(S, v, r) {
  let h = fl(`F(${v}) = ${intSym('', '', v, `(${hS(S)})`).replace(/<span class="ig-lim">.*?<\/span>/, '')} = ${hS(r.F)}`);
  const rules = r.steps.map((s) => s.html).filter(Boolean);
  if (rules.length) h += `<ul class="ig-rules">${rules.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  return h;
}

// valor de F num limite, em HTML
function atHTML(q) {
  if (q.inf) return q.inf > 0 ? '+∞' : '−∞';
  if (q.S) return hS(q.S);
  return approx(q.n);
}

// ------------------------------------------------- comportamento impróprio --
function improperNote(imp, v, what) {
  if (!imp || !imp.improper) return '';
  const parts = (imp.ends || []).map((e) => {
    const where = Math.abs(e.at) === Infinity ? `quando ${v} → ${e.at > 0 ? '+∞' : '−∞'}` : `perto de ${v} = ${hNum(e.at)}`;
    if (e.zero) return `${where}, a função integranda tende para 0 mais depressa do que qualquer potência 1/${v}<sup>p</sup> (decresce exponencialmente), por isso <b>converge</b>`;
    if (!Number.isFinite(e.p)) return `${where}, a função integranda não tende para 0, por isso <b>diverge</b>`;
    const p = Math.round(e.p * 100) / 100;
    const inf = Math.abs(e.at) === Infinity;
    const conv = inf ? e.p < -1.02 : e.p > -0.98;
    const law = inf ? `C·${v}<sup>${FV(p)}</sup>` : `C·|${v} − ${hNum(e.at)}|<sup>${FV(p)}</sup>`;
    const crit = inf ? `converge se o expoente for menor do que −1` : `converge se o expoente for maior do que −1`;
    return `${where}, a função integranda comporta-se como ${law}: ${crit}, por isso <b>${conv ? 'converge' : 'diverge'}</b>`;
  });
  return note(`<b>Integral impróprio</b> (${what}): ${parts.join('; ')}.`);
}

// --------------------------------------------------- função geradora --
// peças de [a, b] onde os sinais (de f, f − c, x − c) não mudam
function fnPieces(f, a, b, extra) {
  const A0 = Number.isFinite(a) ? a : Math.min(-50, b - 50), B0 = Number.isFinite(b) ? b : Math.max(50, a + 50);
  const cuts = [];
  // só cortes onde o sinal muda mesmo (um zero duplo ou o fim de um troço nulo não mudam nada)
  for (const h of extra) {
    for (const r of findRoots(h, A0, B0, 800)) {
      const d = 1e-7 * Math.max(1, Math.abs(r));
      const u = h(r - d), w = h(r + d);
      if (Number.isFinite(u) && Number.isFinite(w) && u !== 0 && w !== 0 && (u > 0) !== (w > 0)) cuts.push(r);
      else if (!Number.isFinite(u) || !Number.isFinite(w)) cuts.push(r);
    }
  }
  const pts = [a, ...cuts.filter((t) => t > a + 1e-12 && t < b - 1e-12).sort((p, q) => p - q), b];
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1] > pts[i]) out.push([pts[i], pts[i + 1]]);
  return out;
}
const midOf = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? 0.5 * (a + b) : Number.isFinite(a) ? a + 1 : Number.isFinite(b) ? b - 1 : 0);

// Junta as peças num bloco de passos (comum a volumes e áreas)
// |u| no integrando: divide os troços onde u muda de sinal e troca |u| por ±u em cada um
function splitAbs(pieces, v) {
  const out = [];
  for (const P of pieces) {
    if (!P.S || P.wall || !P.S.length) { out.push(P); continue; }
    let args;
    try { args = C.absArgs(P.S, v); } catch (e) { args = []; }
    if (!args.length) { out.push(P); continue; }
    const a = Number.isFinite(P.a) ? P.a : Number.isFinite(P.b) ? P.b - 1e3 : -1e3;
    const b = Number.isFinite(P.b) ? P.b : a + 1e3;
    const roots = [];
    for (const u of args) {
      const g = (x) => C.evalSum(u, { [v]: x });
      const N = 400;
      let px = a + (b - a) * 1e-9, pv = g(px);
      for (let i = 1; i <= N; i++) {
        const x = i === N ? b - (b - a) * 1e-9 : a + ((b - a) * (i - 0.381966)) / N, w = g(x);
        if (Number.isFinite(pv) && Number.isFinite(w) && (pv > 0) !== (w > 0) && pv !== 0) {
          let lo = px, hi = x;
          for (let it = 0; it < 64; it++) { const m = 0.5 * (lo + hi); if ((g(m) > 0) === (pv > 0)) lo = m; else hi = m; }
          const r = 0.5 * (lo + hi);
          const ex = C.recognize(r, { tol: 1e-9 });
          roots.push(ex ? C.evalSum(ex, {}) : r);
        }
        px = x; pv = w;
      }
    }
    const cuts = [...new Set(roots.map((r) => +r.toPrecision(14)))].filter((r) => r > P.a && r < P.b).sort((p, q) => p - q);
    const pts = [P.a, ...cuts, P.b];
    for (let i = 0; i < pts.length - 1; i++) {
      const pa = pts[i], pb = pts[i + 1];
      let S;
      try { S = C.fixAbs(P.S, v, midOf(pa, pb)); } catch (e) { S = P.S; }
      const extra = i === 0 && cuts.length ? note(`Como o que está dentro de | | muda de sinal em ${v} = ${cuts.map((r) => hNum(r)).join(', ')}, o integral divide-se ${cuts.length > 1 ? 'nesses pontos' : 'aí'} e em cada parte |u| = ±u.`) : '';
      const title = P.title && cuts.length ? P.title.replace(/ ∈ \[.*\]$/, ` ∈ [${hNum(pa)}, ${hNum(pb)}]`) : P.title;
      out.push({ ...P, a: pa, b: pb, S, title, setup: i === 0 ? (P.setup || '') + extra : '' });
    }
  }
  return out;
}

function assemble({ title, intro, pieces, v, factorHTML, factorVal, total, numericTotal, imp, what }) {
  pieces = splitAbs(pieces, v);
  let h = '';
  let n = 1;
  h += step(n++, title, intro);
  let exactSum = [], allExact = true, sumVal = 0;
  const lines = [];
  pieces.forEach((P, i) => {
    const lbl = pieces.length > 1 ? `${what}<sub>${i + 1}</sub>` : what;
    const lim = (x) => hNum(x);
    let body = P.setup || '';
    if (P.wall) {
      body += fl(`${lbl} ${P.exactArea ? '= ' + hS(P.exactArea) + ' ≈ ' : '≈ '}${approx(P.numeric)}`);
      lines.push({ lbl, val: P.numeric, ex: P.exactArea });
      if (P.exactArea) exactSum = C.add(exactSum, P.exactArea); else allExact = false;
      sumVal += P.numeric;
      h += step(n++, P.title, body);
      return;
    }
    if (P.S && P.S.length === 0) {
      body += fl(`${lbl} = 0`);
      lines.push({ lbl, val: 0, ex: [] });
      return;
    }
    body += fl(`${lbl} = ${factorHTML} ${intSym(lim(P.a), lim(P.b), v, P.S ? `(${hS(P.S)})` : P.body)}`);
    let r = null;
    if (P.S) r = definite(P.S, v, P.a, P.b);
    if (r && r.F) {
      body += `<div class="ig-sub">Primitiva:</div>` + primitiveHTML(P.S, v, r);
      const imp2 = !Number.isFinite(P.a) || !Number.isFinite(P.b);
      const evalLine = imp2
        ? `${lbl} = ${factorHTML} · lim [F(${v})] = ${factorHTML}·(${atHTML(r.B)} − (${atHTML(r.A)}))`
        : `${lbl} = ${factorHTML} [F(${v})]<sub>${lim(P.a)}</sub><sup>${lim(P.b)}</sup> = ${factorHTML}·(${atHTML(r.B)} − (${atHTML(r.A)}))`;
      body += fl(evalLine);
      const val = factorVal * r.value;
      let ex = null;
      if (r.exactVal) { ex = C.mul(r.exactVal, exact(factorVal) || C.num(factorVal)); }
      if (!Number.isFinite(val)) { body += fl(`${lbl} = ∞ (o integral diverge)`); allExact = false; }
      else body += fl(`${lbl} ${ex ? '= ' + hS(ex) + ' ≈ ' : '≈ '}${approx(val)}`);
      lines.push({ lbl, val, ex });
      if (ex) exactSum = C.add(exactSum, ex); else allExact = false;
      sumVal += val;
    } else {
      // só numérico
      const val = P.numeric !== undefined ? P.numeric : (r ? factorVal * r.value : NaN);
      body += note(P.reason || 'Esta primitiva não é imediata (não se obtém com as regras de primitivação habituais), por isso o integral calcula-se numericamente.');
      body += fl(Number.isFinite(val) ? `${lbl} ≈ ${approx(val)}` : `${lbl}: incluído no valor numérico total`);
      lines.push({ lbl, val, ex: null });
      allExact = false;
      sumVal += val;
    }
    h += step(n++, P.title || (pieces.length > 1 ? `Parte ${i + 1}: ${v} ∈ [${lim(P.a)}, ${lim(P.b)}]` : 'Integral'), body);
  });
  // total
  const tot = typeof numericTotal === 'number' && !Number.isNaN(numericTotal) ? numericTotal : sumVal;
  let endBody = '';
  if (pieces.length > 1) endBody += fl(`${what} = ${lines.map((q) => q.lbl).join(' + ')}`);
  const exTot = allExact && exactSum ? exactSum : null;
  const exOk = exTot && Math.abs(C.evalSum(exTot, {}) - tot) <= 1e-7 * Math.max(1, Math.abs(tot));
  if (tot === Infinity) endBody += fl(`${what} = ∞`);
  else endBody += fl(`<b>${what} ${exOk ? '= ' + hS(exTot) + ' ≈ ' : '≈ '}${approx(tot)}</b> ${what === 'V' ? 'u.v.' : 'u.a.'}`);
  endBody += improperNote(imp, v, what === 'V' ? 'volume' : 'área');
  if (imp && imp.improper) endBody += note(tot === Infinity ? `Conclusão: ${what === 'V' ? 'o volume' : 'a área'} <b>não é finit${what === 'V' ? 'o' : 'a'}</b> — o integral impróprio diverge.` : `Conclusão: ${what === 'V' ? 'o volume' : 'a área'} <b>é finit${what === 'V' ? 'o' : 'a'}</b>, apesar de a região ${pieces.some((P) => !Number.isFinite(P.a) || !Number.isFinite(P.b)) ? 'ser ilimitada' : 'não ser limitada'}.`);
  h += step(n, 'Resultado', endBody);
  return h;
}

// R e r de uma fatia [lo, hi] (somas simbólicas ou null) em torno de s = c
//  → lista de { R, r } (r = null: eixo) para θ = 2π (união das partes acima e abaixo)
function ringsFor(slices, c, sym) {
  // slices: [{lo, hi, loS, hiS}] na ordem; devolve coroas da união em raio
  const parts = [];
  for (const iv of slices) {
    if (iv.hi > c) parts.push({ r: Math.max(iv.lo, c) - c, R: iv.hi - c, rS: iv.lo > c ? sym(iv.loS, 1) : null, RS: sym(iv.hiS, 1) });
    if (iv.lo < c) parts.push({ r: c - Math.min(iv.hi, c), R: c - iv.lo, rS: iv.hi < c ? sym(iv.hiS, -1) : null, RS: sym(iv.loS, -1) });
  }
  parts.sort((p, q) => p.r - q.r);
  const out = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && p.r <= last.R + 1e-9) { if (p.R > last.R + 1e-9) { last.R = p.R; last.RS = p.RS; } }
    else out.push({ ...p });
  }
  return out;
}

// ------------------------------------------------------------------ API --
//  gen: { kind: 'fn', p (parseDefinition) } | { kind: 'region', R (prepareRegion), p }
//  devolve { volume: html | null, area: html }
export function buildIntegration({ gen, axis, c, theta, a, b, metrics, surface }) {
  const out = { volume: null, area: null };
  try {
    if (gen.kind === 'region') {
      if (!surface) out.volume = regionVolume(gen, axis, c, theta, metrics);
      out.area = regionArea(gen, axis, c, theta, metrics);
    } else {
      if (!surface) out.volume = fnVolume(gen, axis, c, theta, a, b, metrics);
      out.area = fnArea(gen, axis, c, theta, a, b, metrics);
    }
  } catch (e) {
    const msg = note('Não foi possível montar os passos simbólicos para este caso; o valor numérico continua certo.');
    if (!surface && !out.volume) out.volume = msg;
    if (!out.area) out.area = msg;
  }
  return out;
}

const cTxt = (c) => hNum(c);
const axisTxt = (axis, c) => (axis === 'x' ? `y = ${cTxt(c)}` : `x = ${cTxt(c)}`);
// "x − c" com o sinal certo: x − 2, x + 1, x
const minusC = (v, c) => (c === 0 ? v : c > 0 ? `${v} − ${cTxt(c)}` : `${v} + ${cTxt(-c)}`);

function fnVolume(gen, axis, c, theta, a, b, M) {
  const fS = C.fromAST(gen.p.ast);
  const f = gen.p.fn;
  const nm = gen.name;
  if (axis === 'x') {
    // fatia [min(0, f), max(0, f)], coroas em torno de y = c
    const pcs = fnPieces(f, a, b, [f, (x) => f(x) - c, (x) => Math.max(0, f(x)) + Math.min(0, f(x)) - 2 * c]);
    const half = true;
    const full = theta >= TAU - 1e-9;
    const pieces = pcs.map(([pa, pb]) => {
      const t = midOf(pa, pb);
      const y = f(t);
      const sl = [{ lo: Math.min(0, y), hi: Math.max(0, y), loS: y < 0 ? fS : [], hiS: y < 0 ? [] : fS }];
      const straddle = sl[0].lo < c && sl[0].hi > c;
      if (straddle && !full) return { a: pa, b: pb, numeric: NaN, reason: 'O eixo atravessa a região e θ < 360°: as partes acima e abaixo do eixo rodam para ângulos diferentes; calcula-se numericamente.', body: '…' };
      const sym = (S, sg) => C.scale(C.sub(S, C.num(c)), sg);
      const rings = ringsFor(sl, c, sym);
      let S = [];
      const setupParts = [];
      for (const q of rings) {
        const R2 = C.pow(q.RS, 2), r2 = q.rS ? C.pow(q.rS, 2) : [];
        S = C.add(S, C.sub(R2, r2));
        setupParts.push(`R(x) = ${hS(q.RS)}, &nbsp; r(x) = ${q.rS ? hS(q.rS) : '0'}`);
      }
      if (straddle) setupParts.push('(o eixo atravessa a fatia: disco de raio R = a maior distância)');
      return { a: pa, b: pb, S, setup: fl(setupParts.join('<br>')) };
    });
    const disc = c === 0;
    const intro = `${disc ? '<b>Método dos discos</b>' : '<b>Método das anilhas</b>'} (eixo ${axisTxt(axis, c)}, θ = ${thetaTxt(theta)}): cada fatia vertical de espessura dx roda e dá uma coroa de raio maior R(x) e raio menor r(x) — as distâncias do eixo ao bordo mais afastado e ao mais próximo da região (entre o gráfico de ${nm} e y = 0).`
      + fl(`V = ${fact(theta, half)} ${intSym('a', 'b', 'x', '[R(x)<sup>2</sup> − r(x)<sup>2</sup>]')}`);
    // valores numéricos por peça (para peças sem forma simbólica)
    const gNum = (t) => {
      const y = f(t); const lo = Math.min(0, y), hi = Math.max(0, y);
      let P = 0, Mm = 0;
      if (hi > c) { const r = Math.max(lo, c) - c, R = hi - c; P = R * R - r * r; }
      if (lo < c) { const r = c - Math.min(hi, c), R = c - lo; Mm = R * R - r * r; }
      const m = Math.max(0, 2 * (theta - Math.PI));
      const U = lo < c && hi > c ? Math.max(P, Mm) : P + Mm;
      return ((theta - m) / 2) * (P + Mm) + (m / 2) * U;
    };
    for (const P of pieces) if (P.numeric !== undefined && Number.isFinite(P.a) && Number.isFinite(P.b)) P.numeric = integrate(gNum, P.a, P.b).value;
    return assemble({ title: 'Fórmula', intro, pieces, v: 'x', factorHTML: fact(theta, half), factorVal: theta / 2, numericTotal: M.volume, imp: M.improperV, what: 'V' });
  }
  // eixo x = c: cascas cilíndricas
  if (a < c && b > c && theta > Math.PI + 1e-9) {
    return step(1, '<b>Método das cascas cilíndricas</b>', note(`O eixo x = ${FV(c)} atravessa a região e θ > 180°: as partes à esquerda e à direita do eixo sobrepõem-se ao rodar, e o volume é o da união. Calcula-se numericamente: ${M.volume === Infinity ? '<b>V = ∞</b> (o integral impróprio diverge)' : `<b>V ≈ ${approx(M.volume)}</b> u.v.`}`));
  }
  const pcs = fnPieces(f, a, b, [f, (x) => x - c]);
  const pieces = pcs.map(([pa, pb]) => {
    const t = midOf(pa, pb);
    const sx = Math.sign(t - c) || 1, sf = Math.sign(f(t)) || 1;
    const rad = C.scale(C.sub(C.vari('x'), C.num(c)), sx), h = C.scale(fS, sf);
    return { a: pa, b: pb, S: C.mul(rad, h), setup: fl(`raio da casca: ${hS(rad)}, &nbsp; altura: ${hS(h)}`) };
  });
  const intro = `<b>Método das cascas cilíndricas</b> (eixo ${axisTxt(axis, c)}, θ = ${thetaTxt(theta)}): cada faixa vertical de largura dx, à distância |${minusC('x', c)}| do eixo e com altura |${nm}(x)|, roda e dá uma casca cilíndrica de volume ≈ θ·|${minusC('x', c)}|·|${nm}(x)|·dx.`
    + fl(`V = ${fact(theta, false)} ${intSym('a', 'b', 'x', `|${minusC('x', c)}|·|${nm}(x)|`)}`);
  return assemble({ title: 'Fórmula', intro, pieces, v: 'x', factorHTML: fact(theta, false), factorVal: theta, numericTotal: M.volume, imp: M.improperV, what: 'V' });
}

function fnArea(gen, axis, c, theta, a, b, M) {
  const fS = C.fromAST(gen.p.ast);
  const f = gen.p.fn;
  const nm = gen.name;
  const d = C.diff(fS, 'x');
  const slope = C.pow(C.add(C.num(1), C.pow(d, 2)), 0.5);
  if (axis === 'y' && a < c && b > c && theta > Math.PI + 1e-9) {
    return step(1, 'Área da superfície', note(`O eixo x = ${FV(c)} atravessa a curva e θ > 180°: partes da superfície podem coincidir e contam uma só vez. Calcula-se numericamente: ${M.area === Infinity ? '<b>A = ∞</b> (o integral impróprio diverge)' : `<b>A ≈ ${approx(M.area)}</b> u.a.`}`));
  }
  const pcs = fnPieces(f, a, b, axis === 'x' ? [(x) => f(x) - c] : [(x) => x - c]);
  const pieces = pcs.map(([pa, pb]) => {
    const t = midOf(pa, pb);
    const rho = axis === 'x' ? C.scale(C.sub(fS, C.num(c)), Math.sign(f(t) - c) || 1) : C.scale(C.sub(C.vari('x'), C.num(c)), Math.sign(t - c) || 1);
    const S = C.mul(rho, slope);
    return { a: pa, b: pb, S, setup: fl(`ρ(x) = ${hS(rho)} (distância ao eixo), &nbsp; ${nm}′(x) = ${hS(d)}`) + fl(`ρ(x)·√(1 + ${nm}′(x)<sup>2</sup>) = ${hS(S)}`) };
  });
  const intro = `Cada pedaço ds = √(1 + ${nm}′(x)<sup>2</sup>) dx do gráfico, à distância ρ(x) do eixo ${axisTxt(axis, c)}, gera uma faixa de área θ·ρ(x)·ds.`
    + fl(`A = ${fact(theta, false)} ${intSym('a', 'b', 'x', `ρ(x) √(1 + ${nm}′(x)<sup>2</sup>)`)}`);
  return assemble({ title: 'Fórmula', intro, pieces, v: 'x', factorHTML: fact(theta, false), factorVal: theta, numericTotal: M.area, imp: M.improperA, what: 'A' });
}

// --------------------------------------------------------------- regiões --
// expressão simbólica da extremidade de uma fatia (condição k, raiz '−'/'+'/'lin')
function endpointExpr(R, tag, swap) {
  const cc = R.cons[tag.k];
  if (!cc) return null;
  const P = swap ? cc.poly.x : cc.poly.y;
  if (!P) return null;
  if (tag.r === 'lin') return C.mul(C.neg(P[0]), C.pow(P[1], -1));
  if (tag.r === '-' || tag.r === '+') {
    const D = C.sub(C.pow(P[1], 2), C.scale(C.mul(P[2], P[0]), 4));
    const sq = C.pow(D, 0.5);
    return C.mul(C.add(C.neg(P[1]), tag.r === '+' ? sq : C.neg(sq)), C.pow(C.scale(P[2], 2), -1));
  }
  return null;
}

function regionPieces(R, swap, M) {
  const pts = [M.T0, ...(M.breaks || []), M.T1];
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1] > pts[i] + 1e-12) out.push([pts[i], pts[i + 1]]);
  return out;
}

function regionVolume(gen, axis, c, theta, M) {
  const R = gen.R, swap = axis === 'y';
  const v = swap ? 'y' : 'x', s = swap ? 'x' : 'y';
  const full = theta >= TAU - 1e-9, noOverlap = theta <= Math.PI + 1e-9;
  const ext = tExtent(R, swap);
  const pieces = regionPieces(R, swap, M).map(([pa, pb]) => {
    const t = midOf(pa, pb);
    const ivs = sliceAt(R, t, swap, ext.win);
    const sl = ivs.map((iv) => ({ lo: iv.lo, hi: iv.hi, loS: endpointExpr(R, iv.tl, swap), hiS: endpointExpr(R, iv.th, swap), tl: iv.tl, th: iv.th }));
    if (sl.some((q) => !q.loS || !q.hiS)) return { a: pa, b: pb, body: '…', reason: 'As fronteiras desta parte não se escrevem como funções simples (condições que não são de grau ≤ 2), por isso o integral calcula-se numericamente.' };
    const straddle = sl.some((q) => q.lo < c && q.hi > c);
    const bothSides = sl.some((q) => q.hi > c) && sl.some((q) => q.lo < c);
    if (!full && !noOverlap && bothSides) return { a: pa, b: pb, body: '…', reason: 'Há partes da região dos dois lados do eixo e 180° < θ < 360°: sobrepõem-se só em parte; calcula-se numericamente.' };
    const sym = (S, sg) => C.scale(C.sub(S, C.num(c)), sg);
    let S = [];
    const setup = [];
    if (full || !bothSides) {
      for (const q of ringsFor(sl, c, sym)) {
        S = C.add(S, C.sub(C.pow(q.RS, 2), q.rS ? C.pow(q.rS, 2) : []));
        setup.push(`R(${v}) = ${hS(q.RS)}, &nbsp; r(${v}) = ${q.rS ? hS(q.rS) : '0'}`);
      }
    } else {
      // θ ≤ 180°: as partes acima e abaixo não se sobrepõem — somam-se
      for (const iv of sl) {
        for (const q of ringsFor([iv], c, sym)) {
          S = C.add(S, C.sub(C.pow(q.RS, 2), q.rS ? C.pow(q.rS, 2) : []));
          setup.push(`R(${v}) = ${hS(q.RS)}, &nbsp; r(${v}) = ${q.rS ? hS(q.rS) : '0'}`);
        }
      }
    }
    const bounds = sl.map((q) => `${hS(q.loS)} ≤ ${s} ≤ ${hS(q.hiS)}`).join(' ou ');
    return { a: pa, b: pb, S, setup: `<div class="ig-sub">Fatia: ${bounds}${straddle ? ' (contém o eixo: o raio menor é 0)' : ''}</div>` + fl(setup.join('<br>')) + fl(`R(${v})<sup>2</sup> − r(${v})<sup>2</sup> = ${hS(S)}`) };
  });
  // valores numéricos das peças sem forma simbólica
  const m = Math.max(0, 2 * (theta - Math.PI));
  const gNum = (t) => {
    const ivs = sliceAt(R, t, swap, ext.win);
    let P = 0, Mm = 0;
    const parts = [];
    for (const iv of ivs) {
      if (iv.hi > c) { const r = Math.max(iv.lo, c) - c, Rr = iv.hi - c; P += Rr * Rr - r * r; parts.push([r, Rr]); }
      if (iv.lo < c) { const r = c - Math.min(iv.hi, c), Rr = c - iv.lo; Mm += Rr * Rr - r * r; parts.push([r, Rr]); }
    }
    parts.sort((p, q) => p[0] - q[0]);
    let U = 0, cur = null;
    for (const [r, Rr] of parts) { if (cur && r <= cur[1]) cur[1] = Math.max(cur[1], Rr); else { if (cur) U += cur[1] ** 2 - cur[0] ** 2; cur = [r, Rr]; } }
    if (cur) U += cur[1] ** 2 - cur[0] ** 2;
    return ((theta - m) / 2) * (P + Mm) + (m / 2) * U;
  };
  for (const P of pieces) if (!P.S && Number.isFinite(P.a) && Number.isFinite(P.b)) P.numeric = integrate(gNum, P.a, P.b).value;
  const intro = `<b>Método das anilhas</b> (eixo ${axisTxt(axis, c)}, θ = ${thetaTxt(theta)}): cortando a região perpendicularmente ao eixo, cada fatia de espessura d${v} roda e dá uma coroa — R(${v}) é a distância do eixo ao bordo mais afastado (raio maior) e r(${v}) ao mais próximo (raio menor; 0 se a fatia tocar no eixo).`
    + fl(`V = ${fact(theta, true)} ${intSym(hNum(M.T0), hNum(M.T1), v, `[R(${v})<sup>2</sup> − r(${v})<sup>2</sup>]`)}`)
    + note(`A região vai de ${v} = ${hNum(M.T0)} a ${v} = ${hNum(M.T1)}${(M.breaks || []).length ? `; as fronteiras mudam em ${v} = ${(M.breaks || []).map(hNum).join(', ')}, por isso o integral divide-se em partes` : ''}.`);
  return assemble({ title: 'Fórmula', intro, pieces, v, factorHTML: fact(theta, true), factorVal: theta / 2, numericTotal: M.volume, imp: M.improperV, what: 'V' });
}

function regionArea(gen, axis, c, theta, M) {
  const R = gen.R, swap = axis === 'y';
  const v = swap ? 'y' : 'x';
  const full = theta >= TAU - 1e-9, noOverlap = theta <= Math.PI + 1e-9;
  const ext = tExtent(R, swap);
  if (!full && !noOverlap) {
    return step(1, 'Área da superfície', note(`Com 180° < θ < 360°, partes da superfície geradas pelos dois lados do eixo coincidem só em parte. Calcula-se numericamente: ${M.area === Infinity ? '<b>A = ∞</b> (o integral impróprio diverge)' : `<b>A ≈ ${approx(M.area)}</b> u.a.`}`));
  }
  // cada curva da fronteira (extremidades das fatias) numa peça
  const pieces = [];
  for (const [pa, pb] of regionPieces(R, swap, M)) {
    const t = midOf(pa, pb);
    const ivs = sliceAt(R, t, swap, ext.win);
    let ends = [];
    if (full) {
      // fronteira da união dobrada (a parte de baixo rebatida sobre a de cima)
      const sym = (S, sg) => (S ? C.scale(C.sub(S, C.num(c)), sg) : null);
      const sl = ivs.map((iv) => ({ lo: iv.lo, hi: iv.hi, loS: endpointExpr(R, iv.tl, swap), hiS: endpointExpr(R, iv.th, swap), tl: iv.tl, th: iv.th }));
      for (const q of ringsFor(sl, c, sym)) {
        ends.push({ S: q.RS, val: q.R });
        if (q.rS) ends.push({ S: q.rS, val: q.r });
      }
    } else {
      for (const iv of ivs) {
        for (const [e, tag] of [[iv.lo, iv.tl], [iv.hi, iv.th]]) {
          const S = endpointExpr(R, tag, swap);
          ends.push({ S: S ? C.scale(C.sub(S, C.num(c)), Math.sign(e - c) || 1) : null, val: Math.abs(e - c) });
        }
      }
    }
    for (const E of ends) {
      if (!E.S) { pieces.push({ a: pa, b: pb, body: '…', reason: 'Esta parte da fronteira não tem expressão simples; calcula-se numericamente.', numeric: NaN }); continue; }
      if (E.S.length === 0) continue; // sobre o eixo: raio 0
      const d = C.diff(E.S, v);
      const S = C.mul(E.S, C.pow(C.add(C.num(1), C.pow(d, 2)), 0.5));
      pieces.push({ a: pa, b: pb, S, title: `Fronteira ρ = ${hS(E.S)}, ${v} ∈ [${hNum(pa)}, ${hNum(pb)}]`, setup: fl(`ρ(${v})·√(1 + ρ′(${v})<sup>2</sup>) = ${hS(S)}`) });
    }
  }
  // paredes: coroas planas de área (θ/2)(R² − r²) (ou faixas cónicas degeneradas)
  for (const w of regionWalls(R, swap, c, full, M.T0, M.T1, M.breaks || [])) {
    const val = full ? (w.hi * w.hi - w.lo * w.lo) / 2 : ((w.hi - c) * Math.abs(w.hi - c) - (w.lo - c) * Math.abs(w.lo - c)) / 2;
    const ex = C.recognize(theta * val, { tol: 1e-8 });
    const hN = (x) => { const r = C.recognize(x, { tol: 1e-8 }); return r ? hS(r) : FV(x); };
    pieces.push({ wall: true, a: w.t, b: w.t, exactArea: ex, numeric: theta * val, title: `Parede ${v} = ${hN(w.t)} (segmento perpendicular ao eixo)`,
      setup: fl(`coroa plana: ${full ? `R = ${hN(w.hi)}, r = ${hN(w.lo)}` : `de ${hN(w.lo)} a ${hN(w.hi)}`} → ${fact(theta, true)}·(R<sup>2</sup> − r<sup>2</sup>) ${ex ? '= ' + hS(ex) + ' ≈ ' : '≈ '}${approx(theta * val)}`) });
  }
  const intro = `A superfície é gerada pela fronteira da região. Cada pedaço ds da fronteira, à distância ρ do eixo ${axisTxt(axis, c)}, gera uma faixa de área θ·ρ·ds; somam-se as curvas que formam a fronteira${full ? ' (com 360°, a parte abaixo do eixo, rebatida, e a de cima contam uma só vez onde coincidem)' : ''}. Segmentos perpendiculares ao eixo (paredes) dão coroas de área (θ/2)(R² − r²).`
    + fl(`A = ${fact(theta, false)} ${intSym('', '', 's', 'ρ')} = ${fact(theta, false)} ${intSym('', '', v, `ρ(${v}) √(1 + ρ′(${v})<sup>2</sup>)`)}`);
  return assemble({ title: 'Fórmula', intro, pieces, v, factorHTML: fact(theta, false), factorVal: theta, numericTotal: M.area, imp: M.improperA, what: 'A' });
}
