// Cálculos e dados de: reserva de emergência, cofrinhos com prazo e metas de longo prazo. Puro (sem DOM), testável no Node.
// Não importa state.js nem finance.js (finance depende de state, que depende deste arquivo): as contas do mês ficam aqui.
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js
export const ESSENCIAIS = ['moradia', 'alimentacao', 'transporte', 'saude', 'educacao', 'impostos'];
export const RV = ['acoes', 'fii', 'etf', 'exterior'];
export const FONTES = ['investimentos', 'cofrinho', 'ambos'];
export const MAX_METAS = 30, MAX_DEP = 400;
export const MEDALHAS = [
  ['reserva-1', 'Primeiro mês de reserva', 'A reserva já cobre um mês de gastos essenciais.'],
  ['reserva-metade', 'Metade da reserva', 'Você chegou à metade da meta da reserva de emergência.'],
  ['reserva-completa', 'Reserva completa', 'A reserva cobre todos os meses que você escolheu.'],
  ['meta-1', 'Primeira meta concluída', 'Um cofrinho chegou ao valor-alvo.'],
];

/* ---------- Validação ---------- */
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const VS = v => Number.isSafeInteger(v) && Math.abs(v) < 1e12 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const id = v => S(v, 60) || crypto.randomUUID();
const depositos = v => L(v).map(d => ({ id: id(d.id), date: D(d.date), value: VS(d.value) })).filter(d => d.date && d.value).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DEP);
export const goalsVazio = () => ({ reserve: { months: 0, centers: null, manual: 0, source: '', due: '', upd: '', deposits: [] }, list: [], rv: { target: 0, due: '' }, passive: { target: 0 }, medals: {}, checkin: true, smt: '' });

/** Valida as chaves deste módulo no estado. Recebe o objeto bruto e devolve só as chaves dele. */
export function normaliza(o) {
  const g = O(O(o).goals), r = O(g.reserve), out = goalsVazio();
  out.reserve = { months: Number.isInteger(r.months) && r.months >= 3 && r.months <= 12 ? r.months : 0,
    centers: Array.isArray(r.centers) ? [...new Set(r.centers.map(c => S(c, 60)).filter(c => c && !c.startsWith('_')))].slice(0, 40) : null,
    manual: V(r.manual), source: FONTES.includes(r.source) ? r.source : '', due: D(r.due), upd: D(r.upd), deposits: depositos(r.deposits) };
  out.list = L(g.list).map(m => ({ id: id(m.id), name: S(m.name) || 'Meta', target: V(m.target), due: D(m.due), created: D(m.created), upd: D(m.upd), deposits: depositos(m.deposits) })).filter(m => m.target > 0).slice(0, MAX_METAS);
  out.rv = { target: V(O(g.rv).target), due: D(O(g.rv).due) };
  out.passive = { target: V(O(g.passive).target) };
  out.medals = Object.fromEntries(Object.entries(O(g.medals)).filter(([k, v]) => MEDALHAS.some(m => m[0] === k) && D(v)));
  out.checkin = g.checkin !== false;
  out.smt = typeof g.smt === 'string' && /^\d{4}-\d{2}$/.test(g.smt) ? g.smt : '';
  return { goals: out };
}

/* ---------- Datas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const dias = (de, ate) => Math.round(dn(ate) - dn(de));
export const mesAnterior = ym => { const [a, m] = ym.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
/** Número da semana (de segunda a domingo) contado desde 1970. */
export const semana = iso => Math.floor((dn(iso) + 3) / 7);
const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };

/* ---------- Contas do mês (mesma regra de finance.summary) ---------- */
function porMes(tx) {
  const m = {};
  for (const t of tx || []) {
    const ym = t.date.slice(0, 7), x = m[ym] ||= { receita: 0, centros: {} };
    if (t.cat === RECEITA) x.receita += t.amount; else if (t.cat !== TRANSF && t.cat !== INVEST) x.centros[t.cat] = (x.centros[t.cat] || 0) - t.amount;
  }
  return m;
}
/** Últimos 6 meses fechados (ou os que houver, se nenhum fechou). */
const ultimos = (m, hoje) => { const all = Object.keys(m).sort(), f = all.filter(x => x < hoje.slice(0, 7)); return (f.length ? f : all).slice(-6); };

/** Centros considerados essenciais: os escolhidos ou, sem escolha, os padrão que existirem. */
export const centrosEssenciais = (state, g = state.goals) => { const ok = new Set((state.centers || []).map(c => c.id)); return (g.reserve.centers ?? ESSENCIAIS).filter(c => ok.has(c)); };

/** Gasto essencial típico: mediana mensal dos últimos 6 meses fechados, só nos centros essenciais. */
export function gastoEssencial(state, centros, hoje = hojeLocal()) {
  const m = porMes(state.tx), use = ultimos(m, hoje), cs = new Set(centros);
  const v = use.map(ym => Object.entries(m[ym].centros).reduce((s, [c, x]) => s + (cs.has(c) ? x : 0), 0));
  return { valor: Math.max(0, mediana(v)), meses: use.length, de: use[0] || '', ate: use.at(-1) || '' };
}

/** Quanto guardar por mês e por dia para juntar `falta` até `data`. null sem data; vencida quando a data já passou. */
export function ritmo(falta, hoje, data) {
  if (!data) return null;
  const d = dias(hoje, data); if (d <= 0) return { dias: d, vencida: true, porMes: falta, porDia: falta };
  const meses = d / 30.4375;
  return { dias: d, meses, vencida: false, porMes: Math.ceil(falta / Math.max(1, meses)), porDia: Math.ceil(falta / d) };
}

export const saldo = deps => Math.max(0, (deps || []).reduce((s, d) => s + d.value, 0));
export const liquidos = assets => (assets || []).filter(a => a.liquid).reduce((s, a) => s + a.value, 0);
export const fonteDe = (state, g = state.goals) => g.reserve.source || (liquidos(state.assets) > 0 ? 'investimentos' : 'cofrinho');

/** Situação da reserva de emergência. faixa vem de profile.reserveTarget. */
export function reserva(state, faixa = [3, 6], hoje = hojeLocal()) {
  const g = state.goals, r = g.reserve, centros = centrosEssenciais(state, g), calc = gastoEssencial(state, centros, hoje);
  const essencial = r.manual > 0 ? r.manual : calc.valor, origem = r.manual > 0 ? 'manual' : calc.valor > 0 ? 'extrato' : 'nenhum';
  const meses = r.months || faixa[0], alvo = essencial * meses, fonte = fonteDe(state, g), inv = liquidos(state.assets), cof = saldo(r.deposits);
  const tem = fonte === 'investimentos' ? inv : fonte === 'cofrinho' ? cof : inv + cof, falta = Math.max(0, alvo - tem);
  return { centros, calc, essencial, origem, meses, escolheu: !!r.months, faixa, alvo, fonte, investimentos: inv, cofrinho: cof, tem, falta,
    cobertos: essencial > 0 ? tem / essencial : 0, pct: alvo > 0 ? Math.min(100, tem / alvo * 100) : 0, completa: alvo > 0 && tem >= alvo, ritmo: alvo > 0 ? ritmo(falta, hoje, r.due) : null };
}

/** Última vez que a meta mudou: criação, edição ou depósito. */
export const ultimaAtualizacao = m => [m.created, m.upd, m.deposits.at(-1)?.date].filter(Boolean).sort().at(-1) || '';

/** Situação de um cofrinho: quanto tem, quanto falta, ritmo e se está atrás do ritmo planejado. */
export function statusMeta(m, hoje = hojeLocal()) {
  const tem = saldo(m.deposits), falta = Math.max(0, m.target - tem), concluida = tem >= m.target, rt = concluida ? null : ritmo(falta, hoje, m.due);
  let esperado = 0, atrasado = 0;
  if (!concluida && m.due && m.created && m.created < m.due) {
    const f = Math.min(1, Math.max(0, dias(m.created, hoje) / dias(m.created, m.due)));
    esperado = Math.round(m.target * f); const dif = esperado - tem;
    if (dif >= 1000 && dif > m.target * 0.05) atrasado = dif;
  }
  return { tem, falta, concluida, pct: Math.min(100, tem / m.target * 100), ritmo: rt, esperado, atrasado };
}

/** Check-in semanal: a meta parada há mais tempo (mais de 7 dias), se houver. A reserva entra quando usa o cofrinho. */
export function checkin(state, faixa, hoje = hojeLocal()) {
  const g = state.goals; if (!g.checkin) return null;
  const cands = g.list.map(m => ({ id: m.id, nome: m.name, falta: statusMeta(m, hoje).falta, ult: ultimaAtualizacao(m) }));
  const r = reserva(state, faixa, hoje), u = [g.reserve.upd, g.reserve.deposits.at(-1)?.date].filter(Boolean).sort().at(-1);
  if (r.fonte !== 'investimentos' && r.alvo > 0 && u) cands.push({ id: 'reserva', nome: 'a reserva de emergência', falta: r.falta, ult: u });
  return cands.filter(c => c.falta > 0 && c.ult && dias(c.ult, hoje) > 7).sort((a, b) => a.ult.localeCompare(b.ult))[0] || null;
}

/** Todos os depósitos positivos (reserva e cofrinhos), para a sequência de semanas. */
export const datasDeposito = g => [...g.reserve.deposits, ...g.list.flatMap(m => m.deposits)].filter(d => d.value > 0).map(d => d.date);

/** Semanas seguidas com depósito. A semana atual não quebra a sequência; uma semana sem depósito é tolerada (folga). */
export function sequencia(datas, hoje = hojeLocal()) {
  const tem = new Set(datas.map(semana)), cur = semana(hoje), min = Math.min(cur, ...tem);
  let w = tem.has(cur) ? cur : cur - 1, n = 0, folga = false;
  while (w >= min) { if (tem.has(w)) n++; else if (!folga && tem.has(w - 1)) folga = true; else break; w--; }
  return { semanas: n, folga: n > 0 && folga, estaSemana: tem.has(cur) };
}

/** Marcos que valem agora. As datas de conquista ficam em goals.medals (nunca se perdem). */
export function marcos(state, faixa, hoje = hojeLocal()) {
  const r = reserva(state, faixa, hoje), ok = new Set();
  if (r.essencial > 0 && r.cobertos >= 1) ok.add('reserva-1');
  if (r.alvo > 0 && r.tem >= r.alvo / 2) ok.add('reserva-metade');
  if (r.completa) ok.add('reserva-completa');
  if (state.goals.list.some(m => statusMeta(m, hoje).concluida)) ok.add('meta-1');
  return ok;
}
/** Grava a data dos marcos novos. Devolve os ids que acabaram de ser conquistados. */
export function registraMarcos(state, faixa, hoje = hojeLocal()) {
  const m = state.goals.medals, novos = [...marcos(state, faixa, hoje)].filter(k => !m[k]);
  for (const k of novos) m[k] = hoje;
  return novos;
}

/* ---------- Longo prazo ---------- */
export const rendaVariavel = assets => (assets || []).filter(a => RV.includes(a.cls)).reduce((s, a) => s + a.value, 0);

/** Média mensal dos proventos (sem amortização) nos últimos 12 meses fechados. Divide pelos meses desde o primeiro registro, até 12. */
export function rendaPassiva(dividends, hoje = hojeLocal()) {
  const fim = mesAnterior(hoje.slice(0, 7)); let ini = fim; for (let i = 0; i < 11; i++) ini = mesAnterior(ini);
  const ds = (dividends || []).filter(d => d.kind !== 'amortizacao' && d.value > 0 && d.date), primeiro = ds.map(d => d.date.slice(0, 7)).sort()[0];
  const dentro = ds.filter(d => { const m = d.date.slice(0, 7); return m >= ini && m <= fim; }), total = dentro.reduce((s, d) => s + d.value, 0);
  if (!primeiro || primeiro > fim) return { media: 0, meses: 0, total: 0, de: ini, ate: fim };
  let meses = 1; for (let m = fim; m > (primeiro > ini ? primeiro : ini); m = mesAnterior(m)) meses++;
  return { media: Math.round(total / meses), meses, total, de: primeiro > ini ? primeiro : ini, ate: fim };
}

/** Quanto das contas mensais a renda passiva cobre e quais contas ela já paga inteiras (das menores para as maiores). */
export function cobreContas(bills, renda) {
  const ms = (bills || []).filter(b => b.kind === 'mensal' && b.amount > 0).sort((a, b) => a.amount - b.amount), total = ms.reduce((s, b) => s + b.amount, 0);
  let resto = renda; const pagas = [];
  for (const b of ms) { if (b.amount > resto) break; resto -= b.amount; pagas.push(b.name); }
  return { total, pct: total ? Math.min(100, renda / total * 100) : 0, pagas, contas: ms.length };
}

/** "Poupe mais amanhã": a receita do último mês fechado veio pelo menos 5% acima da típica? */
export function poupeMais(state, hoje = hojeLocal()) {
  const m = porMes(state.tx), mes = mesAnterior(hoje.slice(0, 7)), ult = m[mes]?.receita || 0, use = ultimos(m, hoje);
  const tipica = mediana(use.map(x => m[x].receita));
  if (!m[mes] || use.length < 2 || tipica <= 0 || ult < tipica * 1.05) return null;
  return { mes, ultimo: ult, tipica, alta: (ult / tipica - 1) * 100, atual: state.plan?.save || 0, opcoes: [1, 2].map(pp => ({ pp, mais: Math.round(tipica * pp / 100), novo: (state.plan?.save || 0) + Math.round(tipica * pp / 100) })) };
}
