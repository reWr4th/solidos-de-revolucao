// =============================================================================
//  Álgebra simbólica pequena, para o painel "integração":
//  simplificação (expansão, termos semelhantes, radicais, denominador comum),
//  polinómios numa variável e primitivas por regras, com os passos explicados.
//
//  Representação: uma soma é uma lista de termos { k, f }, com k um número e
//  f uma lista de fatores { b, e } (base e expoente). Bases:
//    { kind: 'var', name }            x ou y
//    { kind: 'c', name: 'pi' | 'e' }  constantes
//    { kind: 'n', v }                 inteiro positivo com expoente fracionário (√2)
//    { kind: 'fn', fn, arg }          sen(u), ln(u), e^u (fn 'exp'), …  (arg é uma soma)
//    { kind: 'sum', s }               soma com expoente não inteiro ou negativo
// =============================================================================

const EPS = 1e-12;
const near = (a, b, tol = 1e-10) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

// fração de denominador pequeno (para mostrar e para os expoentes)
export function ratApprox(v, maxQ = 720) {
  if (!Number.isFinite(v)) return null;
  if (Number.isInteger(v)) return [v, 1];
  for (let q = 2; q <= maxQ; q++) {
    const p = Math.round(v * q);
    if (Math.abs(v - p / q) <= 1e-11 * Math.max(1, Math.abs(v))) return [p, q];
  }
  return null;
}
const snap = (v) => { const r = ratApprox(v, 64); return r ? r[0] / r[1] : v; };

// ------------------------------------------------------------------ bases --
function keyOf(b) {
  switch (b.kind) {
    case 'var': return 'v:' + b.name;
    case 'c': return 'c:' + b.name;
    case 'n': return 'n:' + b.v;
    case 'fn': return 'f:' + b.fn + '(' + sumKey(b.arg) + ')';
    case 'sum': return 's:(' + sumKey(b.s) + ')';
  }
  return '?';
}
function termKey(t) { return t.f.map((q) => keyOf(q.b) + '^' + q.e).join('*'); }
export function sumKey(S) { return S.map((t) => t.k + '*' + termKey(t)).join('+'); }

const hasVarB = (b, v) => (b.kind === 'var' ? b.name === v : b.kind === 'fn' ? sumHasVar(b.arg, v) : b.kind === 'sum' ? sumHasVar(b.s, v) : false);
export function termHasVar(t, v) { return t.f.some((q) => hasVarB(q.b, v)); }
const hasAnyVarB = (b) => (b.kind === 'var' ? true : b.kind === 'fn' ? b.arg.some(termHasAnyVar) : b.kind === 'sum' ? b.s.some(termHasAnyVar) : false);
function termHasAnyVar(t) { return t.f.some((q) => hasAnyVarB(q.b)); }
export function sumHasVar(S, v) { return S.some((t) => termHasVar(t, v)); }

// --------------------------------------------------------------- construção --
export const num = (k) => (k === 0 ? [] : [{ k, f: [] }]);
export const vari = (name) => [{ k: 1, f: [{ b: { kind: 'var', name }, e: 1 }] }];
const single = (b, e = 1) => [{ k: 1, f: [{ b, e }] }];

function sortFactors(f) {
  return f.sort((p, q) => {
    const rank = (b) => ({ n: 0, c: 1, var: 2, sum: 3, fn: 4 }[b.kind]);
    return rank(p.b) - rank(q.b) || (keyOf(p.b) < keyOf(q.b) ? -1 : 1);
  });
}

// junta fatores com a mesma base, dobra números, simplifica radicais; pode devolver uma soma
function normTerm(t) {
  let k = t.k;
  const map = new Map();
  for (const q of t.f) {
    const key = keyOf(q.b);
    const cur = map.get(key);
    if (cur) cur.e = snap(cur.e + q.e); else map.set(key, { b: q.b, e: snap(q.e) });
  }
  const f = [];
  let extra = null; // somas com expoente inteiro positivo: expandir
  for (const q of map.values()) {
    if (Math.abs(q.e) < EPS) continue;
    if (q.b.kind === 'n') {
      // n^e: parte inteira do expoente sai para o coeficiente; √8 = 2√2
      const ip = Math.floor(q.e + 1e-12);
      let e = snap(q.e - ip);
      k *= Math.pow(q.b.v, ip);
      if (e > EPS) {
        const r = ratApprox(e, 12);
        let v = q.b.v;
        if (r) {
          // tira potências perfeitas de índice r[1]
          const idx = r[1];
          for (let p = 2; Math.pow(p, idx) <= v; p++) {
            while (v % Math.pow(p, idx) === 0) { v /= Math.pow(p, idx); k *= Math.pow(p, r[0]); }
          }
        }
        if (v !== 1) f.push({ b: { kind: 'n', v }, e });
      }
      continue;
    }
    if (q.b.kind === 'fn' && q.b.fn === 'exp') {
      // (e^u)^n = e^(n u)
      if (q.e !== 1) { f.push({ b: { kind: 'fn', fn: 'exp', arg: scale(q.b.arg, q.e) }, e: 1 }); continue; }
    }
    if (q.b.kind === 'sum' && Number.isInteger(q.e) && q.e > 0) {
      const p = powInt(q.b.s, q.e);
      extra = extra ? mul(extra, p) : p;
      continue;
    }
    // |u|^(par) = u^(par)
    if (q.b.kind === 'fn' && q.b.fn === 'abs' && Number.isInteger(q.e) && q.e % 2 === 0) {
      const p = q.e > 0 ? powInt(q.b.arg, q.e) : pow(q.b.arg, q.e);
      extra = extra ? mul(extra, p) : p;
      continue;
    }
    f.push(q);
  }
  // várias exp(u)·exp(v) = exp(u+v)
  const exps = f.filter((q) => q.b.kind === 'fn' && q.b.fn === 'exp');
  let ff = f;
  if (exps.length > 1) {
    ff = f.filter((q) => !(q.b.kind === 'fn' && q.b.fn === 'exp'));
    let arg = [];
    for (const q of exps) arg = add(arg, q.b.arg);
    if (arg.length) ff.push({ b: { kind: 'fn', fn: 'exp', arg }, e: 1 });
  }
  const base = [{ k, f: sortFactors(ff) }];
  if (Math.abs(k) < 1e-300) return [];
  return extra ? mul(base, extra) : base;
}

function combine(terms) {
  const map = new Map();
  const order = [];
  for (const t of terms) {
    if (!t.k) continue;
    const key = termKey(t);
    const cur = map.get(key);
    if (cur) cur.k += t.k;
    else { const c = { k: t.k, f: t.f }; map.set(key, c); order.push(c); }
  }
  return order.filter((t) => Math.abs(t.k) > 1e-13 * (1 + Math.abs(t.k)) && !near(t.k, 0, 1e-13)).map((t) => ({ k: snapK(t.k), f: t.f }));
}
// limpa ruído de vírgula flutuante nos coeficientes (1/3 + 1/3 + 1/3 = 1)
function snapK(k) { const r = ratApprox(k, 100000); return r && Math.abs(k - r[0] / r[1]) < 1e-12 * Math.max(1, Math.abs(k)) ? r[0] / r[1] : k; }

export function add(A, B) { return combine([...A, ...B]); }
export function neg(A) { return A.map((t) => ({ k: -t.k, f: t.f })); }
export function sub(A, B) { return add(A, neg(B)); }
export function scale(A, k) { return k === 0 ? [] : combine(A.map((t) => ({ k: t.k * k, f: t.f }))); }
export function mul(A, B) {
  const out = [];
  for (const s of A) for (const t of B) out.push(...normTerm({ k: s.k * t.k, f: [...s.f, ...t.f] }));
  if (out.length > 4000) throw new Error('expressão demasiado grande');
  return combine(out);
}
function powInt(S, n) {
  let r = num(1);
  for (let i = 0; i < n; i++) r = mul(r, S);
  return r;
}

// junta numa fração: soma = N · M, com M um monómio (denominadores) e N uma soma sem denominadores
function together(S) {
  const den = new Map();
  for (const t of S) for (const q of t.f) if (q.e < 0) {
    const key = keyOf(q.b);
    const cur = den.get(key);
    if (!cur || q.e < cur.e) den.set(key, { b: q.b, e: q.e });
  }
  if (!den.size) return null;
  const M = [...den.values()];
  const invF = M.map((q) => ({ b: q.b, e: -q.e }));
  // multiplica fator a fator (os expoentes somam-se antes de expandir)
  const N = combine(S.flatMap((t) => normTerm({ k: t.k, f: [...t.f, ...invF] })));
  return { N, M };
}

export function pow(S, n) {
  if (!S.length) return n > 0 ? [] : num(NaN);
  if (Number.isInteger(n) && n >= 0) return powInt(S, n);
  if (S.length === 1) {
    const t = S[0];
    if (t.k < 0 && !Number.isInteger(n)) {
      // raiz de um negativo: só se o expoente tiver denominador ímpar
      const r = ratApprox(n, 12);
      if (!r || r[1] % 2 === 0) return single({ kind: 'sum', s: S }, n);
    }
    const out = { k: 1, f: [] };
    const ak = Math.abs(t.k), sk = t.k < 0 ? (Math.round(n) % 2 ? -1 : 1) : 1;
    if (Number.isInteger(ak) && !Number.isInteger(n)) out.f.push({ b: { kind: 'n', v: ak }, e: n });
    else {
      const r = ratApprox(ak, 1000);
      if (r && !Number.isInteger(n) && r[1] > 1) { out.f.push({ b: { kind: 'n', v: r[0] }, e: n }, { b: { kind: 'n', v: r[1] }, e: -n }); }
      else out.k = Math.pow(ak, n);
    }
    out.k *= sk;
    for (const q of t.f) {
      // √(x²) = |x|: um expoente par vezes n que não dá par → |x|^(e·n); (x²)^(1/4) fica como está
      if (q.b.kind === 'var' && Number.isInteger(q.e) && q.e % 2 === 0) {
        const en = snap(q.e * n);
        if (!Number.isInteger(en)) {
          const r = ratApprox(en, 12);
          if (!r || r[1] % 2 === 0) return single({ kind: 'sum', s: S }, n);
          out.f.push({ b: fnAtom('abs', [{ k: 1, f: [{ b: q.b, e: 1 }] }])[0].f[0].b, e: en });
          continue;
        }
        if (en % 2 !== 0) { out.f.push({ b: fnAtom('abs', [{ k: 1, f: [{ b: q.b, e: 1 }] }])[0].f[0].b, e: en }); continue; }
      }
      out.f.push({ b: q.b, e: q.e * n });
    }
    return normTerm(out);
  }
  // fator numérico comum: √(40 − 4x²) = 2√(10 − x²)
  if (!Number.isInteger(n)) {
    const k = content(S);
    if (k && Math.abs(k - 1) > 1e-12) return mul(pow(num(k), n), pow(scale(S, 1 / k), n));
  }
  // soma com denominadores: (N/M)^n = N^n / M^n
  const tg = together(S);
  if (tg && tg.N.length) {
    const Np = tg.N.length === 1 ? pow(tg.N, n) : single({ kind: 'sum', s: tg.N }, n);
    const Mp = normTerm({ k: 1, f: tg.M.map((q) => ({ b: q.b, e: q.e * n })) });
    return mul(Np, Mp);
  }
  if (Number.isInteger(n) && n < 0) {
    // fatoriza o conteúdo numérico: 1/(2x+2) fica (1/2)(x+1)⁻¹
    return single({ kind: 'sum', s: S }, n);
  }
  return single({ kind: 'sum', s: S }, n);
}

// mdc dos coeficientes (racionais) de uma soma, positivo; null se não forem racionais
function content(S) {
  let g = null;
  for (const t of S) {
    const r = ratApprox(Math.abs(t.k), 1000);
    if (!r) return null;
    g = g === null ? r : [gcdN(g[0] * r[1], r[0] * g[1]), g[1] * r[1]];
  }
  if (!g) return null;
  const v = g[0] / g[1];
  return v > 0 ? v : null;
}
function gcdN(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a || 1; }

// valores exatos de funções em pontos notáveis (sen(π/6) = 1/2, arcsen(1) = π/2, …)
function specialValue(fn, arg) {
  const v = evalSum(arg, {});
  if (!Number.isFinite(v)) return null;
  // múltiplo racional de π
  const piPart = arg.every((t) => t.f.length === 0 || (t.f.length === 1 && t.f[0].b.kind === 'c' && t.f[0].b.name === 'pi' && t.f[0].e === 1));
  if ((fn === 'sin' || fn === 'cos' || fn === 'tan') && piPart) {
    const val = { sin: Math.sin, cos: Math.cos, tan: Math.tan }[fn](v);
    return recognize(val);
  }
  if (arg.some((t) => t.f.length && !(t.f.length === 1 && t.f[0].b.kind === 'n'))) return null;
  if (fn === 'asin' || fn === 'acos' || fn === 'atan') {
    const val = { asin: Math.asin, acos: Math.acos, atan: Math.atan }[fn](v);
    const r = ratApprox(val / Math.PI, 24);
    if (r && Math.abs(val / Math.PI - r[0] / r[1]) < 1e-12) return scale(single({ kind: 'c', name: 'pi' }), r[0] / r[1]);
    return null;
  }
  if (fn === 'ln' && Math.abs(v - 1) < 1e-15) return num(0);
  if (fn === 'exp' && v === 0) return num(1);
  if (fn === 'abs') return recognize(Math.abs(v)) || null;
  return null;
}

function fnAtom(fn, arg) {
  if (arg.every((t) => !termHasAnyVar(t))) { const sv = specialValue(fn, arg); if (sv) return sv; }
  // simplificações de funções em valores especiais
  if (!arg.length) {
    if (fn === 'sin' || fn === 'tan' || fn === 'asin' || fn === 'atan' || fn === 'sinh') return num(0);
    if (fn === 'cos' || fn === 'exp' || fn === 'cosh') return num(1);
  }
  if (fn === 'ln' && arg.length === 1 && arg[0].f.length === 0 && arg[0].k === 1) return num(0);
  if (fn === 'ln' && arg.length === 1 && arg[0].f.length === 1 && arg[0].k === 1 && arg[0].f[0].b.kind === 'c' && arg[0].f[0].b.name === 'e') return num(arg[0].f[0].e);
  if (fn === 'ln' && arg.length === 1 && arg[0].k === 1 && arg[0].f.length === 1 && arg[0].f[0].b.kind === 'fn' && arg[0].f[0].b.fn === 'exp' && arg[0].f[0].e === 1) return arg[0].f[0].b.arg;
  // e^(k ln u) = u^k
  if (fn === 'exp' && arg.length === 1 && arg[0].f.length === 1 && arg[0].f[0].b.kind === 'fn' && arg[0].f[0].b.fn === 'ln' && arg[0].f[0].e === 1) {
    return pow(arg[0].f[0].b.arg, arg[0].k);
  }
  return [{ k: 1, f: [{ b: { kind: 'fn', fn, arg }, e: 1 }] }];
}

// ------------------------------------------------------------ AST → soma --
export class CasError extends Error {}

export function fromAST(n) {
  switch (n.t) {
    case 'num': return num(n.v);
    case 'const': return n.name === 'pi' ? single({ kind: 'c', name: 'pi' }) : fnAtom('exp', num(1));
    case 'var': return vari(n.name || 'x');
    case 'neg': return neg(fromAST(n.a));
    case 'add': return add(fromAST(n.a), fromAST(n.b));
    case 'sub': return sub(fromAST(n.a), fromAST(n.b));
    case 'mul': return mul(fromAST(n.a), fromAST(n.b));
    case 'div': return mul(fromAST(n.a), pow(fromAST(n.b), -1));
    case 'pow': {
      const B = fromAST(n.b);
      const A = fromAST(n.a);
      if (B.length === 0) return num(1);
      if (B.length === 1 && B[0].f.length === 0) return pow(A, B[0].k);
      // e^u
      if (A.length === 1 && A[0].k === 1 && A[0].f.length === 1 && A[0].f[0].b.kind === 'fn' && A[0].f[0].b.fn === 'exp' && A[0].f[0].e === 1) {
        return fnAtom('exp', mul(A[0].f[0].b.arg, B));
      }
      // k^u = e^(u ln k)
      if (A.length === 1 && A[0].f.length === 0 && A[0].k > 0) return fnAtom('exp', scale(B, Math.log(A[0].k)));
      throw new CasError('potência de expoente variável');
    }
    case 'call': {
      const args = n.args.map(fromAST);
      const u = args[0];
      switch (n.fn) {
        case 'sqrt': return pow(u, 0.5);
        case 'cbrt': return pow(u, 1 / 3);
        case 'nroot': {
          if (args[1].length !== 1 || args[1][0].f.length) throw new CasError('raiz de índice variável');
          return pow(u, 1 / args[1][0].k);
        }
        case 'exp': return fnAtom('exp', u);
        case 'log10': return scale(fnAtom('ln', u), 1 / Math.LN10);
        case 'log2': return scale(fnAtom('ln', u), 1 / Math.LN2);
        case 'logb': {
          if (args[0].length !== 1 || args[0][0].f.length) throw new CasError('base variável');
          return scale(fnAtom('ln', args[1]), 1 / Math.log(args[0][0].k));
        }
        case 'sec': return pow(fnAtom('cos', u), -1);
        case 'csc': return pow(fnAtom('sin', u), -1);
        case 'cot': return mul(fnAtom('cos', u), pow(fnAtom('sin', u), -1));
        case 'tan': return fnAtom('tan', u);
        case 'sin': case 'cos': case 'ln': case 'asin': case 'acos': case 'atan':
        case 'sinh': case 'cosh': case 'tanh': case 'asinh': case 'acosh': case 'atanh': case 'abs':
          return fnAtom(n.fn, u);
        default: throw new CasError('função ' + n.fn);
      }
    }
  }
  throw new CasError('nó ' + n.t);
}

// ------------------------------------------------------------ soma → AST --
const A = {
  num: (v) => ({ t: 'num', v }),
  add: (a, b) => ({ t: 'add', a, b }),
  sub: (a, b) => ({ t: 'sub', a, b }),
  mul: (a, b) => ({ t: 'mul', a, b }),
  div: (a, b) => ({ t: 'div', a, b }),
  pow: (a, b) => ({ t: 'pow', a, b }),
  neg: (a) => ({ t: 'neg', a }),
  call: (fn, ...args) => ({ t: 'call', fn, args }),
};

// número exato quando possível: 3/2 → fração; √2·(2/3)
function numAST(v) {
  const r = ratApprox(v, 1000);
  if (r && r[1] !== 1) return A.div(A.num(r[0]), A.num(r[1]));
  return A.num(r ? r[0] : +v.toPrecision(12));
}

function baseAST(b) {
  switch (b.kind) {
    case 'var': return { t: 'var', name: b.name === 'x' ? undefined : b.name };
    case 'c': return { t: 'const', name: b.name };
    case 'n': return A.num(b.v);
    case 'fn': return A.call(b.fn, toAST(b.arg));
    case 'sum': return toAST(b.s);
  }
}

function factorAST(q) {
  const B = baseAST(q.b);
  if (q.b.kind === 'fn' && q.b.fn === 'exp' && q.e === 1) return B;
  if (q.e === 1) return B;
  if (q.e === 0.5) return A.call('sqrt', B);
  const r = ratApprox(q.e, 64);
  if (r && r[0] === 1 && r[1] === 3) return A.call('cbrt', B);
  if (r && r[1] !== 1) return A.pow(B, A.div(A.num(r[0]), A.num(r[1])));
  return A.pow(B, A.num(q.e));
}

function termAST(t, absK = false) {
  const k = absK ? Math.abs(t.k) : t.k;
  const nums = [], dens = [];
  for (const q of t.f) {
    if (q.e < 0) dens.push({ b: q.b, e: -q.e });
    else nums.push(q);
  }
  let N = null;
  for (const q of nums) { const a = factorAST(q); N = N ? A.mul(N, a) : a; }
  let D = null;
  for (const q of dens) { const a = factorAST(q); D = D ? A.mul(D, a) : a; }
  const r = ratApprox(Math.abs(k), 1000);
  let kn = r ? r[0] : Math.abs(k), kd = r ? r[1] : 1;
  if (!r) { kn = +Math.abs(k).toPrecision(10); kd = 1; }
  let out;
  if (!N && !D) out = kd === 1 ? A.num(kn) : A.div(A.num(kn), A.num(kd));
  else {
    let top = N;
    if (kn !== 1) top = top ? A.mul(A.num(kn), top) : A.num(kn);
    if (!top) top = A.num(1);
    let bot = D;
    if (kd !== 1) bot = bot ? A.mul(A.num(kd), bot) : A.num(kd);
    out = bot ? A.div(top, bot) : top;
  }
  return k < 0 && !absK ? A.neg(out) : out;
}

// grau em x de um termo (para ordenar como um polinómio)
function termDeg(t) {
  let d = 0, other = 0;
  for (const q of t.f) {
    if (q.b.kind === 'var') d += q.e;
    else if (q.b.kind === 'fn' || q.b.kind === 'sum') other = 1;
  }
  return { d, other };
}

export function toAST(S) {
  if (!S.length) return A.num(0);
  const terms = [...S].sort((p, q) => {
    const a = termDeg(p), b = termDeg(q);
    if (a.other !== b.other) return b.other - a.other;
    return b.d - a.d;
  });
  // 10 − x² em vez de −x² + 10
  if (terms.length === 2 && terms[0].k < 0 && terms[1].k > 0) terms.reverse();
  let out = termAST(terms[0]);
  for (let i = 1; i < terms.length; i++) {
    const t = terms[i];
    out = t.k < 0 ? A.sub(out, termAST(t, true)) : A.add(out, termAST(t));
  }
  return out;
}

// ------------------------------------------------------------ avaliação --
const FN = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: (u) => Math.log(u), exp: Math.exp,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh, abs: Math.abs, lnabs: (u) => Math.log(Math.abs(u)),
};
function powR(a, e) {
  if (a >= 0 || Number.isInteger(e)) return Math.pow(a, e);
  const r = ratApprox(e, 15);
  if (r && r[1] % 2 === 1) return (r[0] % 2 ? -1 : 1) * Math.pow(-a, e);
  return NaN;
}
function evalBase(b, env) {
  switch (b.kind) {
    case 'var': return env[b.name];
    case 'c': return b.name === 'pi' ? Math.PI : Math.E;
    case 'n': return b.v;
    case 'fn': return FN[b.fn](evalSum(b.arg, env));
    case 'sum': return evalSum(b.s, env);
  }
  return NaN;
}
export function evalSum(S, env) {
  let s = 0;
  for (const t of S) {
    let p = t.k;
    for (const q of t.f) p *= powR(evalBase(q.b, env), q.e);
    s += p;
  }
  return s;
}

// --------------------------------------------------------- polinómios --
// coeficientes de S como polinómio em v (grau ≤ maxDeg); cada coeficiente é uma soma (sem v)
export function polyIn(S, v, maxDeg = 2) {
  const co = [];
  for (const t of S) {
    let deg = 0;
    const rest = [];
    for (const q of t.f) {
      if (q.b.kind === 'var' && q.b.name === v) { deg = q.e; continue; }
      if (hasVarB(q.b, v)) return null;
      rest.push(q);
    }
    if (!Number.isInteger(deg) || deg < 0 || deg > maxDeg) return null;
    co[deg] = add(co[deg] || [], [{ k: t.k, f: rest }]);
  }
  for (let i = 0; i <= maxDeg; i++) co[i] = co[i] || [];
  return co;
}

// S é polinómio em v com coeficientes numéricos? → array de números
export function numPoly(S, v) {
  const co = [];
  for (const t of S) {
    if (t.f.length === 0) { co[0] = (co[0] || 0) + t.k; continue; }
    if (t.f.length === 1 && t.f[0].b.kind === 'var' && t.f[0].b.name === v && Number.isInteger(t.f[0].e) && t.f[0].e > 0) {
      co[t.f[0].e] = (co[t.f[0].e] || 0) + t.k;
      continue;
    }
    return null;
  }
  for (let i = 0; i < co.length; i++) co[i] = co[i] || 0;
  return co;
}

// ------------------------------------------------------------- derivada --
export function diff(S, v) {
  let out = [];
  for (const t of S) {
    for (let i = 0; i < t.f.length; i++) {
      const q = t.f[i];
      if (!hasVarB(q.b, v)) continue;
      const others = t.f.filter((_, j) => j !== i);
      const base = [{ k: t.k * q.e, f: [...others, { b: q.b, e: q.e - 1 }] }].flatMap(normTerm);
      let inner;
      switch (q.b.kind) {
        case 'var': inner = num(1); break;
        case 'sum': inner = diff(q.b.s, v); break;
        case 'fn': {
          const u = q.b.arg, du = diff(u, v);
          let d;
          switch (q.b.fn) {
            case 'sin': d = fnAtom('cos', u); break;
            case 'cos': d = neg(fnAtom('sin', u)); break;
            case 'tan': d = pow(fnAtom('cos', u), -2); break;
            case 'exp': d = fnAtom('exp', u); break;
            case 'ln': d = pow(u, -1); break;
            case 'asin': d = pow(sub(num(1), pow(u, 2)), -0.5); break;
            case 'acos': d = neg(pow(sub(num(1), pow(u, 2)), -0.5)); break;
            case 'atan': d = pow(add(num(1), pow(u, 2)), -1); break;
            case 'sinh': d = fnAtom('cosh', u); break;
            case 'cosh': d = fnAtom('sinh', u); break;
            case 'asinh': d = pow(add(pow(u, 2), num(1)), -0.5); break;
            case 'abs': d = mul(u, pow(fnAtom('abs', u), -1)); break; // |u|′ = u′·u/|u|
            default: throw new CasError('derivada de ' + q.b.fn);
          }
          // a derivada de f^e é e f^(e-1) f' u'; aqui base = e f^(e-1)·(resto)
          out = add(out, mul(mul(base, d), du));
          continue;
        }
        default: inner = [];
      }
      out = add(out, mul(base, inner));
    }
  }
  return out;
}

// ------------------------------------------------------------ primitivas --
//  integrate(S, v) → { F, steps } ou null se alguma parcela não tiver regra.
//  steps: lista de { rule, html } — html usa o formatador da aplicação.

let H = (S) => JSON.stringify(S); // formatador (substituído pela aplicação)
export function setFormatter(fn) { H = fn; }
const hA = (ast) => H(ast);
const hS = (S) => H(toAST(S));

// fatores constantes vs dependentes de v
function split(t, v) {
  const c = [], d = [];
  for (const q of t.f) (hasVarB(q.b, v) ? d : c).push(q);
  return { c: [{ k: t.k, f: c }], d };
}
// u é a + b·v (linear em v, com coeficientes constantes)? → { a, b } (somas)
function linear(u, v) {
  const p = polyIn(u, v, 1);
  if (!p || !p[1].length) return null;
  if (sumHasVar(p[0], v) || sumHasVar(p[1], v)) return null;
  return { a: p[0], b: p[1] };
}
const isNumSum = (S) => S.every((t) => t.f.length === 0);
const numOf = (S) => S.reduce((s, t) => s + t.k, 0);
const vS = (v) => vari(v);

function integrateFactors(d, v, steps) {
  // d: lista de fatores que dependem de v (termo com coeficiente 1)
  const dd = d.map((q) => ({ ...q }));
  const kind = dd.map((q) => q.b.kind + (q.b.fn ? ':' + q.b.fn : '')).join(',');
  const X = vS(v);
  const isVar = (q) => q.b.kind === 'var' && q.b.name === v;

  // v^n
  if (dd.length === 1 && isVar(dd[0])) {
    const n = dd[0].e;
    if (near(n, -1)) { steps.push({ rule: 'ln', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ln|${v}|` }); return fnAtom('ln', fnAtom('abs', X)); }
    const F = scale(pow(X, n + 1), 1 / (n + 1));
    steps.push({ rule: 'pot', n, html: '' });
    return F;
  }
  // (a + b v)^n, e^(a + b v), sen, cos, sen², cos², sec²
  if (dd.length === 1) {
    const q = dd[0], u = q.b.kind === 'sum' ? q.b.s : q.b.kind === 'fn' ? q.b.arg : null;
    const L = u ? linear(u, v) : null;
    if (q.b.kind === 'sum' && L && isNumSum(L.b)) {
      const bb = numOf(L.b), n = q.e;
      if (near(n, -1)) {
        const F = scale(fnAtom('ln', fnAtom('abs', u)), 1 / bb);
        steps.push({ rule: 'lin', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (a derivada de ${hS(u)} é ${hS(L.b)})` });
        return F;
      }
      const F = scale(pow(u, n + 1), 1 / (bb * (n + 1)));
      steps.push({ rule: 'lin', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (regra da potência com u = ${hS(u)}, du = ${hS(L.b)} d${v})` });
      return F;
    }
    if (q.b.kind === 'fn' && L && isNumSum(L.b)) {
      const bb = numOf(L.b), fn = q.b.fn, e = q.e;
      let F = null, why = '';
      if (fn === 'exp' && e === 1) F = scale(fnAtom('exp', u), 1 / bb);
      else if (fn === 'sin' && e === 1) F = scale(fnAtom('cos', u), -1 / bb);
      else if (fn === 'cos' && e === 1) F = scale(fnAtom('sin', u), 1 / bb);
      else if (fn === 'cos' && e === -2) F = scale(fnAtom('tan', u), 1 / bb);
      else if (fn === 'sinh' && e === 1) F = scale(fnAtom('cosh', u), 1 / bb);
      else if (fn === 'cosh' && e === 1) F = scale(fnAtom('sinh', u), 1 / bb);
      else if ((fn === 'sin' || fn === 'cos') && e === 2) {
        // sen²u = (1 − cos 2u)/2 ; cos²u = (1 + cos 2u)/2
        const s = fn === 'sin' ? -1 : 1;
        F = add(scale(X, 0.5), scale(fnAtom('sin', scale(u, 2)), s / (4 * bb)));
        why = fn === 'sin' ? `  (identidade sen²u = (1 − cos 2u)/2)` : `  (identidade cos²u = (1 + cos 2u)/2)`;
      } else if (fn === 'ln' && e === 1) {
        // ∫ ln u dv = (u ln u − u)/b
        F = scale(sub(mul(u, fnAtom('ln', u)), u), 1 / bb);
        why = '  (por partes: f = ln u, g′ = 1)';
      } else if (fn === 'ln' && e === 2) {
        F = scale(add(sub(mul(u, pow(fnAtom('ln', u), 2)), scale(mul(u, fnAtom('ln', u)), 2)), scale(u, 2)), 1 / bb);
        why = '  (por partes, duas vezes)';
      } else if (fn === 'atan' && e === 1) {
        F = scale(sub(mul(u, fnAtom('atan', u)), scale(fnAtom('ln', add(num(1), pow(u, 2))), 0.5)), 1 / bb);
        why = '  (por partes)';
      }
      if (F) { steps.push({ rule: 'fn', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}${why}` }); return F; }
    }
    // √(quadrática): completar o quadrado
    if (q.b.kind === 'sum' && (q.e === 0.5 || q.e === -0.5 || q.e === -1)) {
      const p = polyIn(q.b.s, v, 2);
      if (p && p[2].length && isNumSum(p[2]) && isNumSum(p[1]) && isNumSum(p[0])) {
        const a2 = numOf(p[2]), a1 = numOf(p[1]), a0 = numOf(p[0]);
        const h = -a1 / (2 * a2); // vértice
        const K = a0 - (a1 * a1) / (4 * a2); // a2 (v − h)² + K
        const w = add(X, num(-h)); // v − h
        if (q.e === 0.5 && a2 < 0 && K > 0) {
          // √(K − |a2| w²) = √|a2| √(r² − w²), r² = K/|a2|
          const r2 = K / -a2;
          const root = pow(add(num(r2), scale(pow(w, 2), -1)), 0.5);
          const F = mul(add(mul(scale(w, 0.5), root), scale(fnAtom('asin', mul(w, pow(num(r2), -0.5))), r2 / 2)), pow(num(-a2), 0.5));
          steps.push({ rule: 'circ', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (∫√(r² − u²) du = (u/2)√(r² − u²) + (r²/2) arcsen(u/r): área sob um arco de circunferência)` });
          return F;
        }
        if (q.e === 0.5 && a2 > 0) {
          const k2 = K / a2;
          const root = pow(add(pow(w, 2), num(k2)), 0.5);
          const F = mul(add(mul(scale(w, 0.5), root), scale(fnAtom('ln', fnAtom('abs', add(w, root))), k2 / 2)), pow(num(a2), 0.5));
          steps.push({ rule: 'hyp', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (∫√(u² + k) du = (u/2)√(u² + k) + (k/2) ln|u + √(u² + k)|)` });
          return F;
        }
        if (q.e === -1 && a2 > 0 && K > 0) {
          // 1/(a2 w² + K) = (1/a2)·1/(w² + c²)
          const c2 = K / a2;
          const F = scale(mul(fnAtom('atan', mul(w, pow(num(c2), -0.5))), pow(num(c2), -0.5)), 1 / a2);
          steps.push({ rule: 'atan', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (∫ du/(u² + c²) = (1/c) arctg(u/c))` });
          return F;
        }
        if (q.e === -0.5 && a2 < 0 && K > 0) {
          const F = mul(fnAtom('asin', mul(w, pow(num(K / -a2), -0.5))), pow(num(-a2), -0.5));
          steps.push({ rule: 'asin', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (∫ du/√(r² − u²) = arcsen(u/r))` });
          return F;
        }
      }
    }
  }
  // substituição: v^m · (a v^(m+1) + c)^n  →  u = a v^(m+1) + c
  if (dd.length === 2) {
    const iv = dd.findIndex(isVar);
    if (iv >= 0) {
      const m = dd[iv].e, o = dd[1 - iv];
      const inner = o.b.kind === 'sum' ? o.b.s : o.b.kind === 'fn' ? o.b.arg : null;
      if (inner) {
        const p = numPoly(inner, v);
        if (p && p.length >= 2) {
          const deg = p.length - 1;
          const onlyTop = p.slice(1, deg).every((c) => c === 0);
          if (onlyTop && near(deg - 1, m) && p[deg] !== 0) {
            const du = p[deg] * deg; // du = du·v^m dv
            const U = vari('u');
            let G = null, desc = '';
            if (o.b.kind === 'sum') {
              G = near(o.e, -1) ? fnAtom('ln', fnAtom('abs', U)) : scale(pow(U, o.e + 1), 1 / (o.e + 1));
            } else if (o.e === 1) {
              const fn = o.b.fn;
              if (fn === 'exp') G = fnAtom('exp', U);
              else if (fn === 'sin') G = neg(fnAtom('cos', U));
              else if (fn === 'cos') G = fnAtom('sin', U);
            }
            if (G) {
              const subst = (S) => substitute(S, 'u', inner);
              const F = scale(subst(G), 1 / du);
              desc = `substituição u = ${hS(inner)}, du = ${hS(scale(pow(X, m), du))} d${v}`;
              steps.push({ rule: 'sub', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (${desc})` });
              return F;
            }
          }
        }
      }
      // por partes: v^n · e^(bv), v^n · sen(bv), v^n · cos(bv), v^n · ln v
      if (o.b.kind === 'fn' && o.e === 1 && Number.isInteger(m) && m >= 1 && m <= 6) {
        const L = linear(o.b.arg, v);
        const fn = o.b.fn;
        if (L && isNumSum(L.b) && (fn === 'exp' || fn === 'sin' || fn === 'cos')) {
          // tabela de derivadas de v^m e primitivas sucessivas de g
          const b = numOf(L.b), u = o.b.arg;
          const prim = (f, j) => { // j-ésima primitiva de g
            if (f === 'exp') return scale(fnAtom('exp', u), Math.pow(b, -j));
            const seq = f === 'sin' ? ['sin', 'cos'] : ['cos', 'sin'];
            // primitivas: sin → −cos → −sin → cos → sin
            const cyc = f === 'sin' ? [['sin', 1], ['cos', -1], ['sin', -1], ['cos', 1]] : [['cos', 1], ['sin', 1], ['cos', -1], ['sin', -1]];
            void seq;
            const [g, s] = cyc[j % 4];
            return scale(fnAtom(g, u), s * Math.pow(b, -j));
          };
          let F = [], dv = pow(X, m), sign = 1;
          for (let j = 1; j <= m + 1; j++) {
            F = add(F, scale(mul(dv, prim(fn, j)), sign));
            dv = diff(dv, v);
            sign = -sign;
            if (!dv.length) break;
          }
          const gname = fn === 'exp' ? `e<sup>${hS(u)}</sup>` : (fn === 'sin' ? 'sen' : 'cos') + '(' + hS(u) + ')';
          steps.push({ rule: 'partes', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (por partes${m > 1 ? ', ' + m + ' vezes' : ''}: f = ${hS(pow(X, m))}, g′ = ${gname})` });
          return F;
        }
        if (fn === 'ln' && o.b.arg.length === 1 && o.b.arg[0].k === 1 && o.b.arg[0].f.length === 1 && isVar(o.b.arg[0].f[0]) && o.b.arg[0].f[0].e === 1) {
          // ∫ v^m ln v = v^(m+1) ln v/(m+1) − v^(m+1)/(m+1)²
          const m1 = m + 1;
          const F = sub(scale(mul(pow(X, m1), fnAtom('ln', X)), 1 / m1), scale(pow(X, m1), 1 / (m1 * m1)));
          steps.push({ rule: 'partes', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (por partes: f = ln ${v}, g′ = ${hS(pow(X, m))})` });
          return F;
        }
      }
      // ln(v)/v
      if (o.b.kind === 'fn' && o.b.fn === 'ln' && o.e === 1 && near(m, -1) && o.b.arg.length === 1 && o.b.arg[0].f.length === 1 && isVar(o.b.arg[0].f[0])) {
        const F = scale(pow(fnAtom('ln', X), 2), 0.5);
        steps.push({ rule: 'sub', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (substituição u = ln ${v}, du = d${v}/${v})` });
        return F;
      }
    }
    // sen(u)·cos(u)
    if (dd.every((q) => q.b.kind === 'fn' && q.e === 1) && dd.map((q) => q.b.fn).sort().join() === 'cos,sin' && sumKey(dd[0].b.arg) === sumKey(dd[1].b.arg)) {
      const L = linear(dd[0].b.arg, v);
      if (L && isNumSum(L.b)) {
        const F = scale(pow(fnAtom('sin', dd[0].b.arg), 2), 1 / (2 * numOf(L.b)));
        steps.push({ rule: 'sub', html: `∫ ${hS([{ k: 1, f: dd }])} d${v} = ${hS(F)}  (substituição u = sen(…))` });
        return F;
      }
    }
  }
  void kind;
  return null;
}

// substitui a variável name pela soma R
export function substitute(S, name, R) {
  let out = [];
  for (const t of S) {
    let term = [{ k: t.k, f: [] }];
    for (const q of t.f) {
      let part;
      if (q.b.kind === 'var' && q.b.name === name) part = pow(R, q.e);
      else if (q.b.kind === 'fn') part = pow(fnAtom(q.b.fn, substitute(q.b.arg, name, R)), q.e);
      else if (q.b.kind === 'sum') part = pow(substitute(q.b.s, name, R), q.e);
      else part = [{ k: 1, f: [q] }];
      term = mul(term, part);
    }
    out = add(out, term);
  }
  return out;
}

// argumentos dos módulos |u| que dependem de v
export function absArgs(S, v) {
  const out = [], seen = new Set();
  const visit = (b) => {
    if (b.kind === 'fn') {
      if (b.fn === 'abs' && hasVarB(b, v)) { const k = sumKey(b.arg); if (!seen.has(k)) { seen.add(k); out.push(b.arg); } }
      b.arg.forEach((t) => t.f.forEach((q) => visit(q.b)));
    } else if (b.kind === 'sum') b.s.forEach((t) => t.f.forEach((q) => visit(q.b)));
  };
  S.forEach((t) => t.f.forEach((q) => visit(q.b)));
  return out;
}
// num troço onde nenhum |u| muda de sinal, troca |u| por ±u (o sinal de u no ponto v = t)
export function fixAbs(S, v, t) {
  const out = [];
  for (const term of S) {
    let tm = [{ k: term.k, f: [] }];
    for (const q of term.f) {
      let part;
      if (q.b.kind === 'fn' && q.b.fn === 'abs' && hasVarB(q.b, v)) {
        const arg = fixAbs(q.b.arg, v, t);
        const sg = Math.sign(evalSum(arg, { [v]: t })) || 1;
        part = pow(scale(arg, sg), q.e);
      } else if (q.b.kind === 'fn') part = pow(fnAtom(q.b.fn, fixAbs(q.b.arg, v, t)), q.e);
      else if (q.b.kind === 'sum') part = pow(fixAbs(q.b.s, v, t), q.e);
      else part = [{ k: 1, f: [q] }];
      tm = mul(tm, part);
    }
    out.push(...tm);
  }
  return combine(out);
}

// troca, em S, a base com chave key pela variável u
function replaceBase(S, key, u) {
  const out = [];
  for (const t of S) {
    let term = [{ k: t.k, f: [] }];
    for (const q of t.f) {
      let part;
      if (keyOf(q.b) === key) part = pow(vari(u), q.e);
      else if (q.b.kind === 'fn') part = pow(fnAtom(q.b.fn, replaceBase(q.b.arg, key, u)), q.e);
      else if (q.b.kind === 'sum') part = pow(replaceBase(q.b.s, key, u), q.e);
      else part = [{ k: 1, f: [q] }];
      term = mul(term, part);
    }
    out.push(...term);
  }
  return combine(out);
}
function candidates(d, v) {
  const out = [];
  const seen = new Set();
  const visit = (b) => {
    if (b.kind === 'fn' && hasVarB(b, v)) {
      const key = keyOf(b);
      if (!seen.has(key)) { seen.add(key); out.push({ key, w: [{ k: 1, f: [{ b, e: 1 }] }] }); }
      b.arg.forEach((t) => t.f.forEach((q) => visit(q.b)));
    } else if (b.kind === 'sum' && hasVarB(b, v)) {
      const key = keyOf(b);
      if (!seen.has(key)) { seen.add(key); out.push({ key, w: b.s }); }
      b.s.forEach((t) => t.f.forEach((q) => visit(q.b)));
    }
  };
  for (const q of d) visit(q.b);
  return out;
}
let subDepth = 0;
function trySubstitution(d, v, steps) {
  if (subDepth > 1) return null;
  for (const { key, w } of candidates(d, v)) {
    let dw;
    try { dw = diff(w, v); } catch (e) { continue; }
    if (!dw.length) continue;
    let q;
    try { q = replaceBase(mul([{ k: 1, f: d }], pow(dw, -1)), key, 'u'); } catch (e) { continue; }
    if (sumHasVar(q, v)) continue;
    subDepth++;
    let r = null;
    try { r = integrate(q, 'u'); } catch (e) { r = null; }
    subDepth--;
    if (!r) continue;
    const F = substitute(r.F, 'u', w);
    steps.push({ rule: 'sub', html: `∫ ${hS([{ k: 1, f: d }])} d${v} = ${hS(F)}  (substituição u = ${hS(w)}, du = ${hS(dw)} d${v}: fica ∫ ${hS(q)} du = ${hS(r.F)})` });
    return F;
  }
  return null;
}

export function integrate(S, v) {
  const steps = [];
  let F = [];
  const powTerms = [];
  for (const t of S) {
    const { c, d } = split(t, v);
    if (!d.length) { F = add(F, mul(c, vS(v))); powTerms.push(t); continue; }
    const sub = [];
    let G = integrateFactors(d, v, sub);
    if (!G) G = trySubstitution(d, v, sub);
    if (!G) return null;
    if (sub.length === 1 && sub[0].rule === 'pot') powTerms.push(t);
    else steps.push(...sub.map((s) => ({ ...s, coef: c })));
    F = add(F, mul(c, G));
  }
  if (powTerms.length) {
    const onlyConst = powTerms.every((t) => !termHasVar(t, v));
    steps.unshift({ rule: 'pot', html: onlyConst ? `primitiva de uma constante: ∫ k d${v} = k${v}` : `regra da potência, termo a termo: ∫ ${v}<sup>n</sup> d${v} = ${v}<sup>n+1</sup>/(n + 1)` });
  }
  return { F, steps };
}

// --------------------------------------------------- reconhecer constantes --
// número → forma exata simples (p/q, p/q·√k, p/q·π, p/q·π√k, p/q·π²), ou null
const SQF = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41, 42, 43, 46, 47];
export function recognize(v, { maxQ, tol = 1e-11 } = {}) {
  if (!Number.isFinite(v)) return null;
  if (Math.abs(v) < Math.max(1e-14, tol * 1e-3)) return [];
  const QM = maxQ || (tol <= 1e-10 ? 1000 : 60);
  const PI = () => single({ kind: 'c', name: 'pi' });
  const RT = (k) => () => [{ k: 1, f: [{ b: { kind: 'n', v: k }, e: 0.5 }] }];
  const bases = [[1, () => num(1)], [Math.PI, PI], [Math.PI * Math.PI, () => single({ kind: 'c', name: 'pi' }, 2)]];
  for (const k of SQF) bases.push([Math.sqrt(k), RT(k)]);
  for (const k of SQF) bases.push([Math.PI * Math.sqrt(k), () => mul(PI(), RT(k)())]);
  // a forma mais simples: menor denominador
  let best = null;
  for (const [B, mk] of bases) {
    const x = v / B;
    const lim = best ? best.q - 1 : QM;
    for (let q = 1; q <= lim; q++) {
      const p = Math.round(x * q);
      if (p !== 0 && Math.abs(x - p / q) <= tol * Math.max(1, Math.abs(x))) { best = { q, val: p / q, mk }; break; }
    }
    if (best && best.q === 1 && B === 1) break;
  }
  return best ? scale(best.mk(), best.val) : null;
}

// ------------------------------------------------------- limite em ±∞ --
// limite de S quando v → dir·∞: {value: soma exata} | {inf: ±1} | null (não sei)
export function limitInf(S, v, dir = 1) {
  let fin = [];
  let infSign = 0;
  for (const t of S) {
    if (!termHasVar(t, v)) { fin.push(t); continue; }
    // classifica: potência de v, exponenciais e^(a v), ln, arctg
    let pw = 0, expK = 0, ln = 0, other = false, atanC = null;
    let coef = t.k;
    for (const q of t.f) {
      if (!hasVarB(q.b, v)) { coef *= evalBase(q.b, {}) ** q.e; continue; }
      if (q.b.kind === 'var') pw += q.e;
      else if (q.b.kind === 'fn' && q.b.fn === 'exp') {
        const L = polyIn(q.b.arg, v, 1);
        if (!L || sumHasVar(L[0], v) || sumHasVar(L[1], v)) { other = true; break; }
        expK += evalSum(L[1], {}) * q.e;
      } else if (q.b.kind === 'fn' && q.b.fn === 'ln') ln += q.e;
      else if (q.b.kind === 'fn' && q.b.fn === 'atan' && q.e === 1 && atanC === null) {
        const L = polyIn(q.b.arg, v, 1);
        if (!L) { other = true; break; }
        atanC = Math.sign(evalSum(L[1], {})) * dir;
      } else if (q.b.kind === 'sum') {
        // (a v^d + …)^e  ~  (a v^d)^e
        const P = numPoly(q.b.s, v);
        if (!P) { other = true; break; }
        const d = P.length - 1;
        if (d < 1) { coef *= Math.pow(P[0], q.e); continue; }
        pw += d * q.e;
        coef *= Math.pow(Math.abs(P[d]), q.e);
      } else { other = true; break; }
    }
    if (other) return null;
    const sgnV = dir < 0 ? (Number.isInteger(pw) && pw % 2 ? -1 : 1) : 1;
    const ek = expK * dir;
    let behaviour; // 0 → 0, 1 → ∞, 2 → constante
    if (ek < -1e-15) behaviour = 0;
    else if (ek > 1e-15) behaviour = 1;
    else if (pw < -1e-12) behaviour = 0;
    else if (pw > 1e-12 || ln > 0) behaviour = 1;
    else if (ln < 0) behaviour = 0;
    else behaviour = 2;
    if (atanC !== null) {
      if (behaviour === 2) { fin.push({ k: t.k * atanC * 0.5, f: [...t.f.filter((q) => !hasVarB(q.b, v)), { b: { kind: 'c', name: 'pi' }, e: 1 }] }); continue; }
    }
    if (behaviour === 0) continue;
    if (behaviour === 1) { infSign += Math.sign(coef * sgnV) || 1; continue; }
    return null;
  }
  if (infSign) return { inf: Math.sign(infSign) };
  return { value: combine(fin.flatMap(normTerm)) };
}
