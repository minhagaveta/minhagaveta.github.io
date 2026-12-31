// Renda que varia ("salário seguro"): para autônomo, comissionado, motorista de app e freelancer.
// A Gaveta olha os meses que já fecharam, tira os gastos do trabalho e a % de impostos que a pessoa informa, sugere um salário fixo
// (Cauteloso = o menor mês; Equilibrado = média dos meses mais fracos; Média = todos) e um colchão para os meses ruins.
// Puro (sem DOM), testável no Node. Não importa state.js nem finance.js (state.js importa este arquivo pelo extras-estado).
// Valores em CENTAVOS inteiros. Meses 'AAAA-MM'. Não prevê renda futura: só usa meses fechados.
// Fontes (consultadas em 31/12/2026): MoneyHelper ("budget for your lowest monthly income"); Penn State Extension, 22/04/2025 (menor mês dos
// últimos 6 e média como base); JPMorgan Chase Institute, out/2019 (colchão de cerca de seis semanas de renda); YNAB (viver com a renda do mês
// passado). "Equilibrado", 5% e 0,5 × salário na revisão são escolhas de projeto, sem fonte própria.
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest';
export const MODOS = { cauteloso: 'Cauteloso', equilibrado: 'Equilibrado', media: 'Média' };
export const AJUDA_MODO = {
  cauteloso: 'O seu pior mês. Quase nunca falta, mas sobra mais para o colchão.',
  equilibrado: 'A média dos meses mais fracos. É o padrão: protege sem apertar demais.',
  media: 'A média de todos os meses. Só funciona com colchão cheio, porque falta com frequência.',
};
export const MIN_MESES = 3, MAX_MESES = 12, MAX_DEP = 400, IMPOSTO_MAX = 50;
export const FONTES = [
  ['MoneyHelper (Reino Unido): orçamento pela menor renda mensal', 'https://www.moneyhelper.org.uk/en/everyday-money/budgeting/how-to-budget-for-an-irregular-income.html'],
  ['Penn State Extension: orçamento com renda irregular (22/04/2025)', 'https://extension.psu.edu/budgeting-with-irregular-income'],
  ['JPMorgan Chase Institute: colchão de seis semanas (out/2019)', 'https://www.jpmorganchase.com/content/dam/jpmc/jpmorgan-chase-and-co/institute/pdf/institute-volatility-cash-buffer-executive-summary.pdf'],
];

const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const DT = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const C = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const S = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const lista = (v, ok, max) => [...new Set(Array.isArray(v) ? v.filter(ok) : [])].slice(0, max);
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const somaMes = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const novoId = () => { try { return crypto.randomUUID(); } catch { return 'c' + Math.random().toString(36).slice(2); } };

export const vazio = () => ({ ativo: false, modo: 'equilibrado', salario: 0, dia: 0, impostoPct: 0, centrosNegocio: [], contasNegocio: [], foraDaBase: [], colchao: { deps: [] }, saldoInicial: 0, resolvidos: [], revisado: '', avisado: '' });
/** Valida a chave rendaVaria (renda que varia). Lixo vira o padrão. */
export function normalizaRV(src) {
  const o = O(src), p = vazio(), c = O(o.colchao);
  const dia = Number.isInteger(o.dia) && o.dia >= 0 && o.dia <= 31 ? o.dia : 0, imp = Number.isInteger(o.impostoPct) && o.impostoPct >= 0 && o.impostoPct <= IMPOSTO_MAX ? o.impostoPct : 0;
  const deps = (Array.isArray(c.deps) ? c.deps : []).filter(d => d && DT(d.date) && Number.isSafeInteger(d.value) && d.value !== 0 && Math.abs(d.value) < 1e12)
    .map(d => ({ id: S(d.id, 60) || novoId(), date: d.date, value: d.value, ...(YM(d.ym) && { ym: d.ym }) })).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DEP);
  return { ...p, ativo: o.ativo === true, modo: Object.hasOwn(MODOS, o.modo) ? o.modo : p.modo, salario: C(o.salario), dia, impostoPct: imp,
    centrosNegocio: lista(o.centrosNegocio, x => typeof x === 'string' && x && !x.startsWith('_') && x.length <= 60, 30),
    contasNegocio: lista(o.contasNegocio, x => typeof x === 'string' && x && x.length <= 80, 20),
    foraDaBase: lista(o.foraDaBase, YM, 36).sort(), colchao: { deps }, saldoInicial: C(o.saldoInicial),
    resolvidos: lista(o.resolvidos, YM, 36).sort(), revisado: YM(o.revisado) ? o.revisado : '', avisado: YM(o.avisado) ? o.avisado : '' };
}

/* ---------- Meses ---------- */
const doTrabalho = (cfg, t) => cfg.centrosNegocio.includes(t.cat) || (t.account && cfg.contasNegocio.includes(t.account));
/** O que "não conta" como renda (reembolso, presente, dinheiro de amigo), marcado na tela Autônomo e MEI. */
const naoConta = (state, t) => { const a = state.autonomo; return !!a && (a.origem?.[t.id] === 'fora'); };
/** Renda do mês: entradas (receitas) menos gastos do trabalho, menos a % de impostos que a pessoa informou. L = floor(max(0, R − N) × (100 − p) / 100). */
export function rendaDoMes(state, ym, cfg = cfgDe(state)) {
  let R = 0, N = 0;
  for (const t of state.tx || []) {
    if (t.demo || !t.date.startsWith(ym)) continue;
    if (t.cat === RECEITA) { if (t.amount > 0 && !naoConta(state, t)) R += t.amount; }
    else if (t.cat !== TRANSF && t.cat !== INVEST && t.amount < 0 && doTrabalho(cfg, t)) N -= t.amount;
  }
  const liq = Math.max(0, R - N), imposto = Math.floor(liq * cfg.impostoPct / 100), L = liq - imposto;
  return { ym, R, N, imposto, L };
}
const cfgDe = state => state.rendaVaria || vazio();
/** Meses fechados com lançamentos (sem os de exemplo), do mais antigo ao mais novo, até 12. `todos` inclui os tirados da conta. */
export function mesesFechados(state, hoje = hojeLocal(), todos = false) {
  const cfg = cfgDe(state), atual = hoje.slice(0, 7), fora = new Set(cfg.foraDaBase);
  const ms = [...new Set((state.tx || []).filter(t => !t.demo).map(t => t.date.slice(0, 7)))].filter(m => m < atual).sort();
  return (todos ? ms : ms.filter(m => !fora.has(m))).slice(-MAX_MESES);
}

/* ---------- Contas ---------- */
const desce50 = v => Math.floor(Math.max(0, v) / 5000) * 5000;
const sobe100 = v => Math.ceil(Math.max(0, v) / 10000) * 10000;
/** Pior sequência de meses fracos: F = máx(0, máx sobre i ≤ j de Σ (S − L_m)). Kadane, O(n). */
export function faltaMaxima(Ls, S) {
  let melhor = 0, atual = 0;
  for (const L of Ls) { atual = Math.max(0, atual + S - L); melhor = Math.max(melhor, atual); }
  return melhor;
}
/** Meses em que teria faltado: o colchão simulado (começando em `inicial`, sem ficar negativo) não cobriria o salário. */
export function mesesQueFaltaria(Ls, S, inicial = 0) {
  let saldo = inicial, n = 0;
  for (const L of Ls) { saldo += L - S; if (saldo < 0) { n++; saldo = 0; } }
  return n;
}
/** Meta do colchão: o maior entre 1,5 salário e a pior sequência de falta, arredondado para cima em R$ 100. */
export const metaColchao = (S, F) => sobe100(Math.max(Math.round(S * 1.5), F));
/** As três sugestões, com o teste nos meses passados. ok = false com menos de 3 meses. */
export function sugestoes(state, hoje = hojeLocal()) {
  const cfg = cfgDe(state), ms = mesesFechados(state, hoje), meses = ms.map(m => rendaDoMes(state, m, cfg)), Ls = meses.map(x => x.L), n = Ls.length;
  if (n < MIN_MESES) return { ok: false, n, meses, modos: null };
  const ord = [...Ls].sort((a, b) => a - b), k = Math.max(1, Math.round(n / 4)), media = v => v.reduce((s, x) => s + x, 0) / v.length;
  const bruto = { cauteloso: ord[0], equilibrado: media(ord.slice(0, k)), media: media(ord) };
  const modos = Object.fromEntries(Object.entries(bruto).map(([m, v]) => { const S = desce50(v), F = faltaMaxima(Ls, S); return [m, { valor: S, faltaria: mesesQueFaltaria(Ls, S, cfg.saldoInicial), F, meta: metaColchao(S, F) }]; }));
  return { ok: true, n, meses, modos, k, menor: ord[0], maior: ord[n - 1] };
}
/** Salário seguro em uso: o valor que a pessoa escolheu ou o sugerido pelo modo. null sem dados nem valor. */
export function salarioSeguro(state, hoje = hojeLocal()) {
  const cfg = cfgDe(state), sug = sugestoes(state, hoje);
  const valor = cfg.salario > 0 ? cfg.salario : sug.ok ? sug.modos[cfg.modo].valor : 0;
  if (!valor) return null;
  const Ls = sug.meses.map(x => x.L), F = faltaMaxima(Ls, valor);
  return { valor, manual: cfg.salario > 0, modo: cfg.modo, sug, F, meta: metaColchao(valor, F), faltaria: sug.ok ? mesesQueFaltaria(Ls, valor, cfg.saldoInicial) : null };
}
/** Renda "segura" para o plano do mês: só quando a pessoa ligou "Minha renda muda todo mês". */
export function rendaSegura(state, ym, hoje = hojeLocal()) {
  const cfg = state?.rendaVaria; if (!cfg?.ativo) return 0;
  try { return salarioSeguro(state, hoje)?.valor || 0; } catch { return 0; }
}

/* ---------- Colchão ---------- */
export const saldoColchao = cfg => Math.max(0, (cfg?.colchao?.deps || []).reduce((s, d) => s + d.value, 0) + (cfg?.saldoInicial || 0));
/** Guarda (valor > 0) ou tira (valor < 0). A retirada não passa do saldo, que nunca fica negativo. Devolve o depósito gravado ou null. */
export function movimenta(cfg, { date, value, ym }) {
  if (!DT(date) || !Number.isSafeInteger(value) || !value) throw new Error('Informe um valor como 1.250,00.');
  const saldo = saldoColchao(cfg), v = value < 0 ? -Math.min(-value, saldo) : value;
  if (!v) throw new Error('O colchão está vazio: não há o que tirar.');
  const d = { id: novoId(), date, value: v, ...(YM(ym) && { ym }) };
  cfg.colchao.deps.push(d); cfg.colchao.deps.sort((a, b) => a.date.localeCompare(b.date));
  if (cfg.colchao.deps.length > MAX_DEP) cfg.colchao.deps.splice(0, cfg.colchao.deps.length - MAX_DEP);
  if (YM(ym) && !cfg.resolvidos.includes(ym)) cfg.resolvidos = [...cfg.resolvidos, ym].sort().slice(-36);
  return d;
}
export const desfazMovimento = (cfg, d, ym) => { cfg.colchao.deps = cfg.colchao.deps.filter(x => x !== d && x.id !== d.id); if (ym) cfg.resolvidos = cfg.resolvidos.filter(x => x !== ym); };
export const pula = (cfg, ym) => { if (!cfg.resolvidos.includes(ym)) cfg.resolvidos = [...cfg.resolvidos, ym].sort().slice(-36); };

/**
 * Dia de se pagar no mês M: usa a renda do mês fechado anterior (L de M−1). D = L − S.
 * D > 0: guardar min(D, meta − saldo); o que passar da meta é excedente (leve para a reserva ou uma meta).
 * D < 0: tirar min(−D, saldo); se o colchão não der, falta o resto.
 */
export function diaDePagar(state, ym, hoje = hojeLocal()) {
  const cfg = cfgDe(state), seg = salarioSeguro(state, hoje); if (!seg) return null;
  const ant = somaMes(ym, -1), r = rendaDoMes(state, ant, cfg), semDados = !(state.tx || []).some(t => !t.demo && t.date.startsWith(ant));
  const S = seg.valor, D = r.L - S, saldo = saldoColchao(cfg), meta = seg.meta;
  const guardar = D > 0 ? Math.max(0, Math.min(D, meta - saldo)) : 0, excedente = D > 0 ? D - guardar : 0;
  const tirar = D < 0 ? Math.min(-D, saldo) : 0, falta = D < 0 ? -D - tirar : 0;
  const data = cfg.dia ? `${ym}-${String(Math.min(cfg.dia, new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate())).padStart(2, '0')}` : `${ym}-01`;
  return { ym, de: ant, semDados, renda: r.L, entradas: r.R, salario: S, D, guardar, excedente, tirar, falta, saldo, meta, data, resolvido: cfg.resolvidos.includes(ym) };
}
/** Revisão (no máximo a cada 3 meses): subir quando o colchão está cheio e a sugestão passou 5% do salário; baixar quando o colchão ficou abaixo de meio salário. */
export function revisao(state, hoje = hojeLocal()) {
  const cfg = cfgDe(state), seg = salarioSeguro(state, hoje); if (!seg || !cfg.ativo) return null;
  const ym = hoje.slice(0, 7); if (cfg.revisado && somaMes(cfg.revisado, 3) > ym) return null;
  const saldo = saldoColchao(cfg), sug = seg.sug.ok ? seg.sug.modos[cfg.modo].valor : 0;
  if (saldo < seg.valor / 2) return { tipo: 'baixar', saldo, salario: seg.valor, sugerido: seg.sug.ok ? seg.sug.modos.cauteloso.valor : 0 };
  if (saldo >= seg.meta && sug >= Math.round(seg.valor * 1.05)) return { tipo: 'subir', saldo, salario: seg.valor, sugerido: sug };
  return null;
}
