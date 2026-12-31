// Cálculos e dados de: reserva de emergência, cofrinhos com prazo e metas de longo prazo. Puro (sem DOM), testável no Node.
// Não importa state.js nem finance.js (finance depende de state, que depende deste arquivo): as contas do mês ficam aqui.
import { plano as planoAnual, guardado as guardadoAnual, dataVenc } from './anuais-calc.js';
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js
export const ESSENCIAIS = ['moradia', 'alimentacao', 'transporte', 'saude', 'educacao', 'impostos'];
export const RV = ['acoes', 'fii', 'etf', 'exterior'];
export const FONTES = ['investimentos', 'cofrinho', 'ambos'];
export const MAX_METAS = 30, MAX_DEP = 400, MAX_ITENS = 40;
/** Projetos de vida (r08): modelos e níveis aceitos. O modelo só preenche a meta; a lista de itens fica nela. */
export const MODELOS = ['bebe', 'casamento', 'juntos', 'sozinho', 'reforma', 'intercambio', 'carro'], NIVEIS = ['eco', 'medio', 'alto'];
export const MEDALHAS = [
  ['reserva-1', 'Primeiro mês de reserva', 'A reserva já cobre um mês de gastos essenciais.'],
  ['reserva-metade', 'Metade da reserva', 'Você chegou à metade da meta da reserva de emergência.'],
  ['reserva-completa', 'Reserva completa', 'A reserva cobre todos os meses que você escolheu.'],
  ['meta-1', 'Primeira meta concluída', 'Um cofrinho chegou ao valor-alvo.'],
  // Desafios e conquistas (r19): só marcos que melhoram a vida financeira, nunca por usar o app ou gastar.
  ['reserva-3', 'Três meses de reserva', 'A reserva já cobre três meses de gastos essenciais.'],
  ['reserva-6', 'Seis meses de reserva', 'A reserva já cobre seis meses de gastos essenciais.'],
  ['divida-quitada', 'Dívida quitada', 'Você quitou uma dívida em Sair das dívidas ou devolveu um empréstimo em Quem me deve.'],
  ['mes-azul', 'Mês fechado no azul', 'Um mês terminou com tudo lançado e sem gastar mais do que entrou.'],
  ['tres-no-plano', 'Três meses no plano', 'Três meses seguidos dentro do plano do mês, sem estourar nada.'],
  ['desafio-1', 'Primeiro desafio cumprido', 'Você terminou um desafio com todos os dias no plano (contando as folgas).'],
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
const N = (v, max = 100000) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
/** Cotação: número positivo ou texto como "5,43". */
const cotacao = v => { const n = typeof v === 'string' ? Number(v.trim().replace(/\./g, '').replace(',', '.')) : v; return typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 1e6 ? Math.round(n * 1e4) / 1e4 : 0; };
const parametros = p => { const x = O(p); return { convidados: N(x.convidados), m2: N(x.m2), semanas: N(x.semanas, 520), pessoas: N(x.pessoas, 50), preco: V(x.preco), aluguelM2: V(x.aluguelM2), moeda: typeof x.moeda === 'string' && /^[A-Z]{3}$/.test(x.moeda.trim().toUpperCase()) ? x.moeda.trim().toUpperCase() : '', cotacao: cotacao(x.cotacao) }; };
/** Itens de um projeto de vida: únicos (entram no alvo) ou mensais (custo depois). `tx` só com lançamentos que ainda existem. */
const itensProjeto = (v, txOk) => { const vistos = new Set(); return L(v).map(i => ({ id: id(i.id), nome: S(i.nome, 60), tipo: i.tipo === 'mensal' ? 'mensal' : 'unico', prev: V(i.prev), pago: V(i.pago), feito: i.feito === true,
  tx: [...new Set(Array.isArray(i.tx) ? i.tx.filter(txOk) : [])].slice(0, 20) })).filter(i => i.nome && !vistos.has(i.id) && vistos.add(i.id)).slice(0, MAX_ITENS); };
/** Alvo de um projeto: soma do previsto dos itens únicos. */
export const alvoItens = itens => (itens || []).filter(i => i.tipo !== 'mensal').reduce((a, i) => a + i.prev, 0);
/** Uma meta da lista. Meta antiga (sem modelo nem itens) sai como sempre foi; projeto de vida ganha modelo, nível, parâmetros, itens, ref e alvoManual. */
function meta(m, txOk) {
  const out = { id: id(m.id), name: S(m.name) || 'Meta', target: V(m.target), due: D(m.due), created: D(m.created), upd: D(m.upd), deposits: depositos(m.deposits) };
  const modelo = MODELOS.includes(m.modelo) ? m.modelo : '', itens = itensProjeto(m.itens, txOk);
  if (!modelo && !itens.length) return out;
  Object.assign(out, { modelo, nivel: NIVEIS.includes(m.nivel) ? m.nivel : 'medio', par: parametros(m.par), itens, ref: D(m.ref), alvoManual: m.alvoManual === true });
  if (!out.alvoManual && itens.length) out.target = alvoItens(itens);
  return out;
}
export const goalsVazio = () => ({ reserve: { months: 0, centers: null, manual: 0, source: '', due: '', upd: '', deposits: [] }, list: [], rv: { target: 0, due: '' }, passive: { target: 0 }, medals: {}, checkin: true, smt: '' });

/** Valida as chaves deste módulo no estado. Recebe o objeto bruto e devolve só as chaves dele. */
export function normaliza(o) {
  const g = O(O(o).goals), r = O(g.reserve), out = goalsVazio();
  const txs = Array.isArray(O(o).tx) ? new Set(o.tx.map(t => t?.id).filter(Boolean)) : null, txOk = t => typeof t === 'string' && t && t.length <= 60 && (!txs || txs.has(t));
  out.reserve = { months: Number.isInteger(r.months) && r.months >= 3 && r.months <= 12 ? r.months : 0,
    centers: Array.isArray(r.centers) ? [...new Set(r.centers.map(c => S(c, 60)).filter(c => c && !c.startsWith('_')))].slice(0, 40) : null,
    manual: V(r.manual), source: FONTES.includes(r.source) ? r.source : '', due: D(r.due), upd: D(r.upd), deposits: depositos(r.deposits) };
  // Projeto de vida com itens fica mesmo com alvo 0 (itens ainda sem valor); meta comum sem alvo sai.
  out.list = L(g.list).map(m => meta(m, txOk)).filter(m => m.target > 0 || m.itens?.length || m.modelo).slice(0, MAX_METAS);
  out.rv = { target: V(O(g.rv).target), due: D(O(g.rv).due) };
  out.passive = { target: V(O(g.passive).target) };
  out.medals = Object.fromEntries(Object.entries(O(g.medals)).filter(([k, v]) => MEDALHAS.some(m => m[0] === k) && D(v)));
  out.checkin = g.checkin !== false;
  out.smt = typeof g.smt === 'string' && /^\d{4}-\d{2}$/.test(g.smt) ? g.smt : '';
  return { goals: out, planCustom: normalizaPersonal(O(o).planCustom) };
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

/** Receita típica: mediana da receita dos últimos 6 meses fechados (a mesma régua de poupeMais). */
export function receitaTipica(state, hoje = hojeLocal()) {
  const m = porMes(state.tx), use = ultimos(m, hoje);
  return { valor: Math.max(0, mediana(use.map(x => m[x].receita))), meses: use.length };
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
  const tem = saldo(m.deposits), falta = Math.max(0, m.target - tem), concluida = m.target > 0 && tem >= m.target, rt = concluida ? null : ritmo(falta, hoje, m.due);
  let esperado = 0, atrasado = 0;
  if (!concluida && m.due && m.created && m.created < m.due) {
    const f = Math.min(1, Math.max(0, dias(m.created, hoje) / dias(m.created, m.due)));
    esperado = Math.round(m.target * f); const dif = esperado - tem;
    if (dif >= 1000 && dif > m.target * 0.05) atrasado = dif;
  }
  return { tem, falta, concluida, pct: m.target > 0 ? Math.min(100, tem / m.target * 100) : 0, ritmo: rt, esperado, atrasado };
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

/** Marcos que valem agora. As datas de conquista ficam em goals.medals (nunca se perdem).
 * mes-azul e tres-no-plano dependem dos meses encerrados e do plano: saem de desafios-calc (conquistasDosMeses). */
export function marcos(state, faixa, hoje = hojeLocal()) {
  const r = reserva(state, faixa, hoje), ok = new Set();
  if (r.essencial > 0 && r.cobertos >= 1) ok.add('reserva-1');
  if (r.alvo > 0 && r.tem >= r.alvo / 2) ok.add('reserva-metade');
  if (r.completa) ok.add('reserva-completa');
  if (state.goals.list.some(m => statusMeta(m, hoje).concluida)) ok.add('meta-1');
  if (r.essencial > 0 && r.cobertos >= 3) ok.add('reserva-3');
  if (r.essencial > 0 && r.cobertos >= 6) ok.add('reserva-6');
  // Dívida quitada: a que ficou marcada como quitada em Sair das dívidas, ou um "peguei emprestado" devolvido inteiro em Quem me deve.
  const pago = x => (Array.isArray(x.movs) ? x.movs : []).reduce((s, m) => s + (m?.valor > 0 ? m.valor : 0), 0);
  if ((state.tools?.debts || []).some(d => d.quitada) || (state.emprestimos?.regs || []).some(x => x.tipo === 'peguei' && x.valor > 0 && pago(x) >= x.valor)) ok.add('divida-quitada');
  if ((state.desafios?.hist || []).some(x => x.ok && !x.enc)) ok.add('desafio-1');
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

/* ---------- Personalização do Planejamento do mês (chave planCustom) ---------- */
// Fica aqui, e não em plano.js, porque plano.js importa state.js e finance.js: validar lá criaria um ciclo state → extras-estado → plano → state.
// Formato: { metodo: '' | 'pague', m: { [método]: { grupos: [{ id, nome, ajuda, cor, pct, valor, futuro }], maps: { centro: grupo }, resto } }, pague: { dia } }
export const PLAN_METODOS = ['kakebo', 'r503020', 'basezero', 'envelopes', 'potes', 'pague'], PLAN_VALOR = ['basezero', 'envelopes'], MAX_GRUPOS = 12;
const GID = /^[a-z0-9][a-z0-9_-]{0,39}$/, CID = /^[a-z0-9][a-z0-9_-]{0,59}$/;
const pctOk = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 10) / 10 : null;
export const personalVazio = () => ({ metodo: '', m: {}, pague: { dia: 0 } });
/** Valida a personalização dos métodos. Recebe o objeto bruto (pode ser lixo) e devolve sempre um objeto íntegro. */
export function normalizaPersonal(o) {
  const p = O(o), out = personalVazio();
  out.metodo = p.metodo === 'pague' ? 'pague' : '';
  out.pague.dia = Number.isInteger(O(p.pague).dia) && p.pague.dia >= 1 && p.pague.dia <= 31 ? p.pague.dia : 0;
  for (const [k, d] of Object.entries(O(p.m))) {
    if (!PLAN_METODOS.includes(k)) continue;
    const valor = PLAN_VALOR.includes(k), vistos = new Set();
    const grupos = L(O(d).grupos).map(g => ({ id: typeof g.id === 'string' && GID.test(g.id) ? g.id : '', nome: S(g.nome, 40) || 'Grupo', ajuda: S(g.ajuda, 120),
      cor: typeof g.cor === 'string' && /^g[1-6]$/.test(g.cor) ? g.cor : 'g1', pct: valor || k === 'kakebo' ? null : pctOk(g.pct) ?? 0, valor: valor ? V(g.valor) : 0, futuro: g.futuro === true }))
      .filter(g => g.id && !vistos.has(g.id) && vistos.add(g.id)).slice(0, MAX_GRUPOS);
    const gasto = grupos.filter(g => !g.futuro).map(g => g.id);
    if (!grupos.length || (!valor && !gasto.length)) continue;
    const maps = Object.fromEntries(Object.entries(O(O(d).maps)).filter(([c, g]) => CID.test(c) && gasto.includes(g)).slice(0, 80));
    out.m[k] = { grupos, maps, resto: gasto.includes(O(d).resto) ? d.resto : valor ? '' : gasto[0] };
  }
  return out;
}

/* ---------- Para onde vai o que eu guardo: reserva, caixinhas, cofrinhos e longo prazo ---------- */
const positivosNoMes = (deps, ym) => (deps || []).filter(d => d.value > 0 && d.date.startsWith(ym)).reduce((s, d) => s + d.value, 0);
/** Quanto foi separado no mês em cada lugar (só os depósitos, sem as retiradas e pagamentos). investido: aplicações líquidas do extrato. */
export function separadoNoMes(state, ym) {
  const g = state.goals || goalsVazio(), a = state.anuais?.list || [];
  const reserva = positivosNoMes(g.reserve.deposits, ym), cofrinhos = g.list.reduce((s, m) => s + positivosNoMes(m.deposits, ym), 0), caixinhas = a.reduce((s, x) => s + positivosNoMes(x.deps, ym), 0);
  const investido = Math.max(0, (state.tx || []).filter(t => t.cat === INVEST && t.date.startsWith(ym)).reduce((s, t) => s - t.amount, 0));
  return { reserva, caixinhas, cofrinhos, investido, total: reserva + caixinhas + cofrinhos + investido };
}
/** As quatro gavetas do dinheiro guardado, lidas de onde já estão (goals, anuais e carteira), sem copiar nada. */
export function paraOndeVai(state, faixa = [3, 6], hoje = hojeLocal()) {
  const g = state.goals || goalsVazio(), ym = hoje.slice(0, 7), a = state.anuais || { list: [], incluiMes: false }, R = reserva({ ...state, goals: g }, faixa, hoje);
  const cx = a.list.map(x => { const p = planoAnual(x, ym, a.incluiMes); return { id: x.id, nome: x.name, tem: guardadoAnual(x), alvo: p.alvo, porMes: p.porMes, prox: p.proxima?.ym || '', data: p.proxima ? dataVenc(x, p.proxima.ym) : '' }; });
  const cf = g.list.map(m => { const st = statusMeta(m, hoje); return { id: m.id, nome: m.name, tem: st.tem, alvo: m.target, due: m.due, concluida: st.concluida, porMes: st.ritmo && !st.ritmo.vencida ? st.ritmo.porMes : 0 }; });
  const soma = (l, k) => l.reduce((s, i) => s + i[k], 0), rv = rendaVariavel(state.assets);
  const caixinhas = { tem: soma(cx, 'tem'), alvo: soma(cx, 'alvo'), porMes: soma(cx, 'porMes'), n: cx.length, itens: cx };
  const cofrinhos = { tem: soma(cf, 'tem'), alvo: soma(cf, 'alvo'), porMes: soma(cf, 'porMes'), n: cf.length, itens: cf };
  const prazos = [...cx.filter(i => i.data && i.tem < i.alvo).map(i => ({ tipo: 'caixinha', id: i.id, nome: i.nome, data: i.data, falta: i.alvo - i.tem })),
    ...cf.filter(i => i.due && !i.concluida).map(i => ({ tipo: 'cofrinho', id: i.id, nome: i.nome, data: i.due, falta: Math.max(0, i.alvo - i.tem) }))].sort((p, q) => p.data.localeCompare(q.data));
  const reservaG = { tem: R.tem, alvo: R.alvo, completa: R.completa, fonte: R.fonte }, longo = { tem: rv, alvo: g.rv.target };
  return { reserva: reservaG, caixinhas, cofrinhos, longo, total: R.tem + caixinhas.tem + cofrinhos.tem + rv, mes: separadoNoMes({ ...state, goals: g }, ym), prazos };
}
