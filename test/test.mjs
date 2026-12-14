import { parseDefinition, evalConstant, ParseError } from '../src/parser.js';
import { computeMetrics, defaultLimits, formatPiFraction } from '../src/numerics.js';
import { buildSolid } from '../src/geometry.js';

let fails = 0, passes = 0;
const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
function check(name, cond, extra = '') {
  if (cond) passes++;
  else { fails++; console.log('FALHOU:', name, extra); }
}

// ---------- parser: avaliação
const cases = [
  ['x^2 - x + 2', 3, 8],
  ['y = x^2 - x + 2', 3, 8],
  ['f(x) = 2x^2', 3, 18],
  ['f: y = 3x', 2, 6],
  ['4ln(x+1) - 0.2sin(2x)', 1, 4 * Math.log(2) - 0.2 * Math.sin(2)],
  ['4ln(x+1) - 0.2sen(2x)', 1, 4 * Math.log(2) - 0.2 * Math.sin(2)],
  ['sen x', 1, Math.sin(1)],
  ['sen 2x', 1, Math.sin(2)],
  ['sen x cos x', 1, Math.sin(1) * Math.cos(1)],
  ['sen^2(x) + cos^2(x)', 0.7, 1],
  ['sen²x', 0.7, Math.sin(0.7) ** 2],
  ['xsenx', 2, 2 * Math.sin(2)],
  ['-x^2', 3, -9],
  ['2^-x', 1, 0.5],
  ['2^3^2', 0, 512],
  ['e^x', 1, Math.E],
  ['ex', 2, 2 * Math.E],
  ['exp(x)', 1, Math.E],
  ['2pi x', 1, 2 * Math.PI],
  ['πx', 1, Math.PI],
  ['sqrt(4 - x^2)', 0, 2],
  ['raiz(4-x^2)', 1, Math.sqrt(3)],
  ['√x', 4, 2],
  ['|x - 1|', -2, 3],
  ['||x|-1|', -0.5, 0.5],
  ['2|x|', -3, 6],
  ['|x||x|', -3, 9],
  ['x^(1/3)', -8, -2],
  ['cbrt(x)', -27, -3],
  ['nroot(x, 3)', -8, -2],
  ['log(x)', 100, 2],
  ['ln(x)', Math.E, 1],
  ['log(2, 8)', 0, 3],
  ['log2(8)', 0, 3],
  ['log_2(x)', 32, 5],
  ['0,5x', 4, 2],
  ['1,25 + x', 0, 1.25],
  ['(x+1)(x-1)', 3, 8],
  ['x(x+1)', 2, 6],
  ['1/2x', 4, 2],
  ['tg(x)', 0.3, Math.tan(0.3)],
  ['arctg(x)', 1, Math.PI / 4],
  ['x²', 3, 9],
  ['x³ − 2·x', 2, 4],
  ['max(x, 1)', 0, 1],
  ['abs(x)', -2, 2],
  ['5', 7, 5],
  ['e^(-x^2)', 1, Math.exp(-1)],
  ['sen(1,5x)', 1, Math.sin(1.5)],
];
for (const [src, x, want] of cases) {
  try {
    const p = parseDefinition(src);
    const got = p.fn(x);
    check(`avaliar ${src} em ${x}`, close(got, want, 1e-12), `obtido ${got}, esperado ${want}`);
  } catch (e) {
    check(`avaliar ${src}`, false, e.message);
  }
}

// nomes
check('nome f(x)=', parseDefinition('g(x) = x').name === 'g');
check('nome f: y', parseDefinition('h: y = x').name === 'h');
check('sem nome', parseDefinition('x+1').name === null);

// erros esperados
for (const bad of ['', 'x^', '(x+1', 'x+1)', 'sin()', 'foo(x)', 'x^2 + y^2 = 4', 'y + 1', 'a x', 'x,2']) {
  let threw = false;
  try { parseDefinition(bad); } catch (e) { threw = e instanceof ParseError; if (!threw) console.log(e); }
  check(`erro esperado para «${bad}»`, threw);
}

// derivadas simbólicas vs numéricas
for (const src of ['x^2 - x + 2', '4ln(x+1) - 0.2sen(2x)', 'sqrt(4-x^2)', 'e^(-x^2)', 'x^x', 'tg(x)', 'arcsen(x/2)', 'x^(1/3)', '|x-1|', 'sen^2(x)', 'log(x)', 'cosh(x)']) {
  const p = parseDefinition(src);
  for (const x of [0.3, 0.7, 1.3]) {
    const h = 1e-6;
    const num = (p.fn(x + h) - p.fn(x - h)) / (2 * h);
    if (!Number.isFinite(num)) continue;
    check(`derivada ${src} em ${x}`, close(p.df(x), num, 1e-6), `${p.df(x)} vs ${num}`);
  }
}

// HTML
console.log('HTML:', parseDefinition('x^2 - x + 2').html);
console.log('HTML:', parseDefinition('4ln(x+1) - 0.2sin(2x)').html);
console.log('HTML:', parseDefinition('sqrt(4-x^2)').html);
console.log('HTML:', parseDefinition('sen^2(x) + 1/2x').html);

// constantes
check('const pi', close(evalConstant('pi'), Math.PI));
check('const 2pi/3', close(evalConstant('2pi/3'), (2 * Math.PI) / 3));
check('const sqrt(2)', close(evalConstant('sqrt(2)'), Math.SQRT2));
check('const -1,5', close(evalConstant('-1,5'), -1.5));

// ---------- métricas
const TAU = 2 * Math.PI;
function M(src, a, b, axis, deg) {
  const p = parseDefinition(src);
  return computeMetrics({ f: p.fn, df: p.df, a, b, axis, theta: (deg * Math.PI) / 180, key: src });
}
// Ox, discos: pi ∫0^2 (x^2-x+2)^2 = 176π/15
let m = M('x^2 - x + 2', 0, 2, 'x', 360);
check('V Ox parábola', close(m.volume, (176 * Math.PI) / 15, 1e-12), m.volume);
check('fração', formatPiFraction(m.fracV) === '176π/15', formatPiFraction(m.fracV));
// 240° → 2/3 do volume
m = M('x^2 - x + 2', 0, 2, 'x', 240);
check('V Ox 240°', close(m.volume, ((176 * Math.PI) / 15) * (2 / 3), 1e-12), m.volume);
console.log('  240°:', m.volume, formatPiFraction(m.fracV));
// Oy, cascas: 2π ∫0^2 x(x^2-x+2) = 32π/3
m = M('x^2 - x + 2', 0, 2, 'y', 360);
check('V Oy parábola', close(m.volume, (32 * Math.PI) / 3, 1e-12), m.volume);
// esfera r = 2: V = 32π/3, A = 16π
m = M('sqrt(4 - x^2)', -2, 2, 'x', 360);
check('V esfera', close(m.volume, (32 * Math.PI) / 3, 1e-10), m.volume);
check('A esfera', close(m.area, 16 * Math.PI, 1e-8), m.area);
console.log('  esfera:', formatPiFraction(m.fracV), formatPiFraction(m.fracA));
// cone: y = x em [0, 1] em torno de Ox: V = π/3, A = π√2
m = M('x', 0, 1, 'x', 360);
check('V cone', close(m.volume, Math.PI / 3, 1e-12), m.volume);
check('A cone', close(m.area, Math.PI * Math.SQRT2, 1e-12), m.area);
// Oy com intervalo a atravessar o eixo: x^2 em [-2, 2] → as metades coincidem: V = 2π∫0^2 x·x^2 = 8π
m = M('x^2', -2, 2, 'y', 360);
check('V Oy par simétrico', close(m.volume, 8 * Math.PI, 1e-9), m.volume);
// A lateral do paraboloide y = r^2, r em [0,2]: 2π∫ r sqrt(1+4r^2) dr = (π/6)(17^(3/2) - 1)
const Apar = (Math.PI / 6) * (Math.pow(17, 1.5) - 1);
check('A Oy par simétrico', close(m.area, Apar, 1e-6), `${m.area} vs ${Apar}`);
// θ = 90° (sem sobreposição): V = θ∫|x||f| = (π/2)·2·4 = 4π
m = M('x^2', -2, 2, 'y', 90);
check('V Oy 90° sem sobreposição', close(m.volume, 4 * Math.PI, 1e-9), m.volume);
// assimétrico: f = x+3 em [-1, 2] em torno de Oy, 360°: união
// r∈[0,1]: segmentos [0, 3+r] e [0, 3-r] → max = 3+r ; r∈[1,2]: só lado direito: 3+r
// V = 2π ∫0^2 r(3+r) dr = 2π(6 + 8/3) = 52π/3
m = M('x+3', -1, 2, 'y', 360);
check('V Oy assimétrico', close(m.volume, (52 * Math.PI) / 3, 1e-9), m.volume);
// eixo deslocado: y = c e x = c
function MC(src, a, b, axis, deg, c) {
  const p = parseDefinition(src);
  return computeMetrics({ f: p.fn, df: p.df, a, b, axis, theta: (deg * Math.PI) / 180, c });
}
m = MC('x^2', 0, 2, 'x', 360, -1);
check('V em y = −1 (anilhas)', close(m.volume, (176 * Math.PI) / 15, 1e-10), m.volume);
m = MC('x^2', 0, 2, 'y', 360, -1);
check('V em x = −1 (cascas)', close(m.volume, (40 * Math.PI) / 3, 1e-10), m.volume);
m = MC('x', 0, 1, 'x', 360, 1);
check('V em y = 1 (fatia abaixo do eixo)', close(m.volume, (2 * Math.PI) / 3, 1e-10), m.volume);
m = MC('x^2', 0, 2, 'x', 360, 1);
check('V em y = 1 (eixo corta a região)', close(m.volume, (Math.PI * (38 + 8 * Math.SQRT2)) / 15, 1e-9), m.volume);
m = MC('sqrt(4-x^2)', -2, 2, 'x', 360, 0);
check('c = 0 igual ao habitual', close(m.volume, (32 * Math.PI) / 3, 1e-9), m.volume);
m = MC('x^2', 1, 3, 'y', 360, 1);
check('V em x = 1 com a = 1', close(m.volume, (68 * Math.PI) / 3, 1e-9), m.volume);
// integrais impróprios
m = MC('1/x', 1, Infinity, 'x', 360, 0);
check('Gabriel: V = π', close(m.volume, Math.PI, 1e-8) && m.improperV.improper, m.volume);
check('Gabriel: A = ∞', m.area === Infinity, m.area);
m = MC('e^(-x)', 0, Infinity, 'x', 360, 0);
check('e^-x: V = π/2', close(m.volume, Math.PI / 2, 1e-8), m.volume);
m = MC('1/x', 0, 1, 'x', 360, 0);
check('1/x em [0,1]: V = ∞', m.volume === Infinity, m.volume);
// Ox com função que muda de sinal: sin(x) em [0, 2π]: V = π·π = π²
m = M('sin(x)', 0, TAU, 'x', 360);
check('V sin', close(m.volume, Math.PI * Math.PI, 1e-10), m.volume);
// domínio parcial
m = M('sqrt(4 - x^2)', -3, 3, 'x', 360);
check('V esfera com domínio parcial', close(m.volume, (32 * Math.PI) / 3, 1e-8), m.volume);
check('aviso domínio', m.warnings.length > 0);

// integral divergente: 1/x em [0, 2] em torno de Ox → volume infinito
m = M('1/x', 0, 2, 'x', 360);
check('1/x diverge', m.volume === Infinity, m.volume);
// integral impróprio convergente: 1/raiz(x) em [0,1] em torno de Oy: 2π∫ x·x^(-1/2) = 2π·2/3
m = M('1/sqrt(x)', 0, 1, 'y', 360);
check('1/sqrt(x) Oy converge', Math.abs(m.volume - (4 * Math.PI) / 3) < 1e-6, m.volume);

// ---------- modo superfície
function MS(src, a, b, axis, deg) {
  const p = parseDefinition(src);
  return computeMetrics({ f: p.fn, df: p.df, a, b, axis, theta: (deg * Math.PI) / 180, key: src + '|s', surface: true });
}
m = MS('sqrt(4 - x^2)', -2, 2, 'x', 360);
check('superfície esfera 16π', close(m.area, 16 * Math.PI, 1e-8), m.area);
m = MS('x', 0, 1, 'x', 360);
check('superfície cone π√2', close(m.area, Math.PI * Math.SQRT2, 1e-12), m.area);
m = MS('x^2', 0, 1, 'y', 360);
check('superfície paraboloide', close(m.area, (Math.PI / 6) * (Math.pow(5, 1.5) - 1), 1e-9), m.area);
{
  const p = parseDefinition('x^2 - x + 2');
  const g = buildSolid({ f: p.fn, a: 0, b: 2, axis: 'x', theta: Math.PI, res: 2, surface: true });
  check('geometria superfície sem bases', g.ends.idx.length === 0 && g.caps === null && g.rims.length === 2 && g.outline0.length === 0);
  const s2 = buildSolid({ f: p.fn, a: 0, b: 2, axis: 'x', theta: Math.PI, res: 2 });
  check('geometria sólido com bases', s2.ends.idx.length > 0 && s2.caps && s2.caps.idx.length > 0);
  // em Oy com [a, b] a atravessar o eixo, a face "de cima" da casca tem de ser a mesma dos dois lados
  const q = parseDefinition('x^2');
  const gy = buildSolid({ f: q.fn, a: -2, b: 2, axis: 'y', theta: 2 * Math.PI, res: 1, surface: true });
  const { pos, idx } = gy.lateral;
  let up = 0, down = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t] * 3, B = idx[t + 1] * 3, Cc = idx[t + 2] * 3;
    const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
    const vx = pos[Cc] - pos[A], vy = pos[Cc + 1] - pos[A + 1], vz = pos[Cc + 2] - pos[A + 2];
    const ny = uz * vx - ux * vz;
    if (ny > 1e-12) up++; else if (ny < -1e-12) down++;
  }
  check('orientação coerente da casca em Oy', up > 0 && down === 0, `up ${up} down ${down}`);
}

// limites por omissão
const dl = (s) => defaultLimits(parseDefinition(s).fn);
console.log('limites:', dl('x^2 - x + 2'), dl('sqrt(4-x^2)'), dl('sqrt(x)'), dl('ln(x)'), dl('1/x'), dl('4ln(x+1) - 0.2sin(2x)'));
check('lim esfera', JSON.stringify(dl('sqrt(4-x^2)')) === '[-2,2]');
check('lim parábola', JSON.stringify(dl('x^2 - x + 2')) === '[0,2]');

// geometria
const p = parseDefinition('x^2 - x + 2');
for (const axis of ['x', 'y']) {
  for (const deg of [360, 240]) {
    const g = buildSolid({ f: p.fn, a: 0, b: 2, axis, theta: (deg * Math.PI) / 180, res: 2 });
    const okPos = g.lateral.pos.every(Number.isFinite);
    check(`geometria ${axis} ${deg}`, okPos && g.lateral.idx.length > 0, '');
    if (deg === 360) console.log(`  ${axis}: vértices ${g.lateral.pos.length / 3}, bounds`, g.bounds);
  }
}

// ---------- método dos cilindros
{
  const { MethodPlan, phaseAt, pieceSums, recommendedView, CHECKPOINTS, T_END } = await import('../src/method.js');
  const ph = (t) => { const p = phaseAt(t); return `${p.phase}${p.k}`; };
  check('fase 0', ph(0) === 'sweep0' && ph(0.49) === 'sweep0');
  check('fase 0.5', ph(0.5) === 'split1' && ph(0.99) === 'split1' && ph(1) === 'split2');
  check('fase 5', ph(5) === 'split10' && ph(5.49) === 'split10', ph(5));
  check('fase suave', ph(5.5) === 'smooth10' && ph(6.79) === 'smooth10');
  check('fase revela', ph(6.8) === 'reveal10' && ph(7.39) === 'reveal10' && ph(T_END) === 'done10');
  check('checkpoints', CHECKPOINTS.length === 13 && CHECKPOINTS.every((t, i) => i === 0 || t > CHECKPOINTS[i - 1]));

  // cilindro: f constante
  const xs = Float64Array.from([0, 1.5, 3]), two = Float64Array.from([2, 2]);
  const c = pieceSums('x', 2 * Math.PI, xs, two, two);
  check('cilindro V', close(c.V, 12 * Math.PI) && close(c.A, 12 * Math.PI), JSON.stringify(c));
  // tronco de cone (raios 1 → 3, comprimento 2): V = π h (r² + rR + R²)/3, A = π (r + R) g
  const fr = pieceSums('x', 2 * Math.PI, Float64Array.from([0, 2]), Float64Array.from([1]), Float64Array.from([3]));
  check('tronco V', close(fr.V, (Math.PI * 2 * 13) / 3) && close(fr.A, Math.PI * 4 * Math.hypot(2, 2)), JSON.stringify(fr));
  // casca cilíndrica: raios 1 → 2, altura 3 → V = π(4 − 1)·3 = 9π; anel: A = π(4 − 1) = 3π
  const sh = pieceSums('y', 2 * Math.PI, Float64Array.from([1, 2]), Float64Array.from([3]), Float64Array.from([3]));
  check('casca V', close(sh.V, 9 * Math.PI) && close(sh.A, 3 * Math.PI), JSON.stringify(sh));
  // união em Oy: f = x + 3 em [−1, 2], 1 peça de altura 3,5
  const ux = Float64Array.from([-1, 2]), uh = Float64Array.from([3.5]);
  const u360 = pieceSums('y', 2 * Math.PI, ux, uh, uh, { union: true });
  const u270 = pieceSums('y', 1.5 * Math.PI, ux, uh, uh, { union: true });
  check('união 360', close(u360.V, 14 * Math.PI, 1e-8), u360.V / Math.PI);
  check('união 270', close(u270.V, 11.375 * Math.PI, 1e-8), u270.V / Math.PI);

  // convergência para o valor exato
  const P = parseDefinition('x^2 - x + 2');
  for (const axis of ['x', 'y']) {
    for (const surface of [false, true]) {
      const ex = computeMetrics({ f: P.fn, df: P.df, a: 0, b: 2, axis, theta: 2 * Math.PI, surface });
      const plan = new MethodPlan({ f: P.fn, a: 0, b: 2, axis, theta: 2 * Math.PI, surface, exact: ex });
      const last = plan.table[plan.table.length - 1];
      check(`método V ${axis}`, Math.abs(last.V / ex.volume - 1) < 2e-6, `${last.V} vs ${ex.volume}`);
      check(`método A troncos ${axis}`, Math.abs(last.Afr / ex.area - 1) < 2e-6, `${last.Afr} vs ${ex.area}`);
      check(`método A cilindros ${axis}`, Math.abs(last.Acyl / plan.cylLimit - 1) < 2e-6 && Math.abs(last.Acyl / ex.area - 1) > 0.01, `${last.Acyl} vs ${plan.cylLimit}`);
      const err = plan.table.map((r) => Math.abs(r.V - ex.volume));
      check(`método erro decresce ${axis}`, err[10] < err[5] && err[5] < err[1], err.join(' '));
      // nas divisões mostram-se os valores das peças novas (os da tabela)
      const start = plan.at(5.0), mid = plan.at(5.1), sm0 = plan.at(5.5);
      check(`método divisão ${axis}`, start.n === 1024 && close(start.V, last.V, 1e-12) && close(mid.V, last.V, 1e-12) && close(sm0.V, last.V, 1e-9), `${start.V} ${mid.V} ${sm0.V} ${last.V}`);
      const sm = plan.at(6.79);
      check(`método suavização ${axis}`, close(sm.V, last.Vfr, 1e-9) && close(sm.A, last.Afr, 1e-9));
      const sw = plan.at(0.1);
      check(`método varrimento ${axis}`, sw.theta < 2 * Math.PI && sw.V < plan.table[0].V);
    }
  }

  // vista recomendada (superfície oca)
  const rv = (s, a, b, axis, surface, deg = 360) => recommendedView({ f: parseDefinition(s).fn, a, b, axis, theta: (deg * Math.PI) / 180, surface });
  check('vista esfera', rv('sqrt(4-x^2)', -2, 2, 'x', true).kind === 'cut' && rv('sqrt(4-x^2)', -2, 2, 'x', true).clip);
  const par = rv('sqrt(x)', 0, 2, 'x', true);
  check('vista paraboloide', par.kind === 'open' && par.dir[0] > 0, JSON.stringify(par));
  check('vista taça Oy', rv('x^2', 0, 2, 'y', true).kind === 'above');
  check('vista cúpula Oy', rv('4 - x^2', 0, 2, 'y', true).kind === 'below');
  check('vista parcial', rv('x^2 - x + 2', 0, 2, 'x', false, 240).kind === 'wedge');
  check('vista sólido', rv('x^2 - x + 2', 0, 2, 'x', false).clip === null);
}

// ---------- regiões (desigualdades)
{
  const { parseRegion, isRegionInput, toHTML } = await import('../src/parser.js');
  const { prepareRegion, regionMetrics, displayBox, tExtent } = await import('../src/region.js');
  const { buildRegionSolid } = await import('../src/region3d.js');
  const C = await import('../src/cas.js');
  const { setFormatters, buildIntegration } = await import('../src/integral.js');
  const PI = Math.PI;
  check('isRegionInput', isRegionInput('y > x^2; y < 3') && !isRegionInput('x^2 - 1'));
  const r1 = parseRegion('y>x^2 + 1; y<3');
  check('região: 2 condições', r1.constraints.length === 2 && r1.text === 'y > x² + 1; y < 3', r1.text);
  const r2 = parseRegion('D: 0 < x < 2; 0 <= y <= x^2');
  check('região: nome e cadeias', r2.name === 'D' && r2.constraints.length === 4 && r2.text === '0 < x < 2; 0 ≤ y ≤ x²', r2.text);
  check('região: chavetas', parseRegion('y > x^2 + 1 {y < 3}').constraints.length === 2);
  const throwsR = (s) => { try { parseRegion(s); return false; } catch (e) { return e instanceof ParseError; } };
  check('região: igualdade recusada', throwsR('y = x^2; y < 3'));
  check('região: sem variáveis recusada', throwsR('1 < 2'));
  check('região: expressão em falta', throwsR('y > ; y < 3'));
  let threw = false;
  try { parseDefinition('x^2 + y^2 = 10'); } catch (e) { threw = /região/.test(e.message); }
  check('equação sugere região', threw);

  const RV = (src, axis, c, deg) => regionMetrics(prepareRegion(parseRegion(src)), { axis, c, theta: (deg * PI) / 180 });
  const casesR = [
    ['y > x^2 + 1; y < 3', 'x', 0, 360, (176 * Math.SQRT2 * PI) / 15],
    ['y > x^2 + 1; y < 3', 'y', 0, 360, 2 * PI],
    ['y > x^2 + 1; y < 3', 'x', -1, 360, (256 * Math.SQRT2 * PI) / 15],
    ['x^2 + y^2 < 10', 'x', 0, 360, (40 * Math.sqrt(10) * PI) / 3],
    ['x^2 + y^2 < 10', 'y', 0, 180, (40 * Math.sqrt(10) * PI) / 3],
    ['x^2 + (y - 3)^2 < 1', 'x', 0, 360, 6 * PI * PI],
    ['x^2 + (y - 3)^2 < 1', 'x', 0, 270, 4.5 * PI * PI],
    ['0 < x < 2; 0 < y < x^2', 'y', 0, 360, 8 * PI],
    ['0 < y < sqrt(x); x < 4', 'y', 0, 360, (128 * PI) / 5],
    ['y > |x|; y < 5', 'y', 0, 360, (125 * PI) / 3],
    ['0 < y < sen(x); 0 < x < pi', 'y', 0, 360, 2 * PI * PI],
    ['y < ln(x); y > 0; x < e', 'y', 0, 360, (PI * (Math.E ** 2 + 1)) / 2],
    ['y < 1/x; y > 0; x > 1', 'x', 0, 360, PI],
    ['1 < x^2 + y^2 < 4', 'x', 0, 360, (4 / 3) * PI * 7],
  ];
  for (const [src, axis, c, deg, ex] of casesR) {
    const m = RV(src, axis, c, deg);
    check(`região V ${src} O${axis} c=${c} ${deg}°`, close(m.volume, ex, 1e-7), `${m.volume} vs ${ex}`);
  }
  check('região área esfera', close(RV('x^2 + y^2 < 10', 'x', 0, 360).area, 40 * PI, 1e-7));
  check('região área toro', close(RV('x^2 + (y - 3)^2 < 1', 'x', 0, 360).area, 12 * PI * PI, 1e-7));
  check('Gabriel em Oy: V infinito', RV('y < 1/x; y > 0; x > 1', 'y', 0, 360).volume === Infinity);
  check('Gabriel em Ox: A infinita', RV('y < 1/x; y > 0; x > 1', 'x', 0, 360).area === Infinity);
  check('y > x^2: V infinito', RV('y > x^2', 'x', 0, 360).volume === Infinity);
  const ub = prepareRegion(parseRegion('y > x^2'));
  const ex1 = tExtent(ub, false);
  check('y > x^2: ilimitada em x', ex1.T0 === -Infinity && ex1.T1 === Infinity);
  const db = displayBox(ub);
  check('y > x^2: caixa de desenho truncada', db.truncated && db.y0 >= -1e-9 && db.y1 <= 10 && Math.abs(db.x1 - Math.sqrt(db.y1)) < 0.2, JSON.stringify(db));
  const de = displayBox(prepareRegion(parseRegion('y > e^x')));
  check('y > e^x: caixa perto da origem', de.x0 > -10 && de.x1 < 5, JSON.stringify(de));
  const sol = buildRegionSolid({ R: prepareRegion(parseRegion('x^2 + y^2 < 10')), axis: 'x', c: 0, theta: (240 * PI) / 180, res: 1 });
  check('sólido da região: malha', sol.lateral.idx.length > 0 && sol.caps && sol.caps.idx.length > 0 && sol.curve0.length >= 1);
  const solS = buildRegionSolid({ R: prepareRegion(parseRegion('x^2 + y^2 < 10')), axis: 'y', c: 2, theta: PI, res: 1, surface: true });
  check('superfície da região: sem secções', solS.caps === null && Math.abs(solS.bounds.max[0] - (2 + 2 + Math.sqrt(10))) < 1e-6, JSON.stringify(solS.bounds));

  // CAS: módulos e raízes
  const T = (S) => C.toAST(S);
  const x = C.vari('x');
  const sq = C.pow(C.pow(x, 2), 0.5);
  check('√(x²) = |x|', sq.length === 1 && sq[0].f[0].b.kind === 'fn' && sq[0].f[0].b.fn === 'abs');
  const a2 = C.pow(C.fromAST(parseDefinition('|x|').ast), 2);
  check('|x|² = x²', a2.length === 1 && a2[0].f[0].b.kind === 'var' && a2[0].f[0].e === 2);
  const fx = C.fixAbs(C.fromAST(parseDefinition('|x - 1| + x').ast), 'x', 0);
  check('fixAbs', close(C.evalSum(fx, { x: 3 }), -2 + 3) && C.absArgs(fx, 'x').length === 0);
  void T;

  // painel de integração: resultados exatos
  setFormatters(toHTML, (v) => String(+v.toPrecision(7)));
  const res = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const ig = (src, axis, c, deg) => {
    const p = parseRegion(src), R = prepareRegion(p), theta = (deg * PI) / 180;
    return buildIntegration({ gen: { kind: 'region', R, p, name: 'D' }, axis, c, theta, metrics: regionMetrics(R, { axis, c, theta }), surface: false });
  };
  const igF = (src, a, b, axis, c, deg) => {
    const p = parseDefinition(src), theta = (deg * PI) / 180;
    return buildIntegration({ gen: { kind: 'fn', p, name: 'f' }, axis, c, theta, a, b, metrics: computeMetrics({ f: p.fn, df: p.df, a, b, axis, theta, c }), surface: false });
  };
  const o1 = ig('y > x^2 + 1; y < 3', 'x', 0, 360);
  check('integração: R e r', /R\(x\) = 3/.test(res(o1.volume)) && /r\(x\) = x 2 \+ 1/.test(res(o1.volume)), res(o1.volume).slice(0, 400));
  check('integração: volume exato', /V = 176 √ 2 π 15 ≈ 52\.1298/.test(res(o1.volume)));
  const o2 = ig('x^2 + y^2 < 10', 'x', 0, 360);
  check('integração: área esfera', /A = 40π ≈ 125\.6637/.test(res(o2.area)));
  const o3 = igF('1/x', 1, Infinity, 'x', 0, 360);
  check('integração: Gabriel V = π converge', /V = π ≈ 3\.1416/.test(res(o3.volume)) && /converge/.test(res(o3.volume)));
  check('integração: Gabriel A diverge', /A = ∞/.test(res(o3.area)) && /diverge/.test(res(o3.area)));
  const o4 = igF('x^2', 0, 2, 'y', -1, 360);
  check('integração: cascas com eixo x = −1', /V = 40π 3/.test(res(o4.volume)));
  const o5 = igF('|x|', -1, 2, 'x', 0, 360);
  check('integração: |x| dividido em x = 0', /A = 5 √ 2 π/.test(res(o5.area)) && /V = 3π/.test(res(o5.volume)));
}

console.log(`\n${passes} passaram, ${fails} falharam`);
process.exit(fails ? 1 : 0);
