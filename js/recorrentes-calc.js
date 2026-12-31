// Cálculos e dados de: recorrentes (lançamentos e parcelas automáticos). Puro (sem DOM), testável no Node.
// Não importa finance.js (o estado importa este arquivo e viraria um ciclo): quem chama passa a função `chave` (merchantKey).
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) && v >= '2000-01-01' && v <= '2099-12-31' ? v : '';
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const novoId = () => crypto.randomUUID();
import { procuraParecidos, origem } from './duplicados-calc.js';
import { nDiaUtil, ultimoDiaUtil } from './datas-calc.js';
export const MAX_UTIL = 10, MAX_REGRAS = 100, MAX_VEZES = 600, MAX_PARCELAS = 120, MAX_FEITOS = 6000, MAX_LOTES = 20, JANELA = 365, GUARDA = 400;
export const FREQS = { mensal: 'Todo mês', semanal: 'Toda semana', anual: 'Todo ano' };
const ESTADOS = ['lancado', 'pulado', 'extrato'], ESPECIAIS = ['_receita', '_transf', '_invest'];

/** Uma regra validada, ou null. amount em centavos com sinal (+ entra, − sai). */
function regra(x) {
  const desc = S(x.desc, 80), amount = Number.isSafeInteger(x.amount) && x.amount !== 0 && Math.abs(x.amount) < 1e12 ? x.amount : 0, start = D(x.start);
  if (!desc || !amount || !start) return null;
  const parc = Number.isInteger(x.parc) && x.parc >= 2 && x.parc <= MAX_PARCELAS ? x.parc : 0;
  let freq = FREQS[x.freq] ? x.freq : 'mensal', endKind = ['data', 'vezes'].includes(x.endKind) ? x.endKind : '', end = D(x.end), times = Number.isInteger(x.times) && x.times >= 1 && x.times <= MAX_VEZES ? x.times : 0;
  if (parc) { freq = 'mensal'; endKind = 'vezes'; times = parc; }
  if (endKind === 'data' && (!end || end < start)) endKind = '';
  if (endKind === 'vezes' && !times) endKind = '';
  const day = Number.isInteger(x.day) && x.day >= 1 && x.day <= 31 ? x.day : +start.slice(8, 10);
  const ajuste = parc && Number.isSafeInteger(x.ajuste) && Math.abs(x.ajuste) < 10000 ? x.ajuste : 0;
  // util: N-ésimo dia útil do mês (1 a 10; o 5º é o prazo do salário) ou −1 (último dia útil). Só em regra mensal sem parcelas; 0 = dia fixo (dados antigos ficam iguais).
  const util = freq === 'mensal' && !parc && Number.isInteger(x.util) && ((x.util >= 1 && x.util <= MAX_UTIL) || x.util === -1) ? x.util : 0;
  return { id: S(x.id, 60) || novoId(), desc, amount, cat: typeof x.cat === 'string' && /^[a-z0-9_-]{1,60}$/.test(x.cat) ? x.cat : '', account: S(x.account, 80),
    freq, day, start, endKind, end: endKind === 'data' ? end : '', times: endKind === 'vezes' ? times : 0, parc, ajuste, auto: x.auto === true, ...(util && { util }) };
}

/** Valida a chave `recur`: { rules, done: [{ r, d, st, tx, lote }], lotes: [{ id, at, tipo, n }] }. */
export function normaliza(o) {
  const R = obj(obj(o).recur), ids = new Set();
  const rules = L(R.rules).map(regra).filter(r => r && !ids.has(r.id) && ids.add(r.id)).slice(0, MAX_REGRAS);
  const vistos = new Set();
  const done = L(R.done).map(x => ({ r: S(x.r, 60), d: D(x.d), st: ESTADOS.includes(x.st) ? x.st : '', tx: S(x.tx, 60), lote: S(x.lote, 60) }))
    .filter(x => ids.has(x.r) && x.d && x.st && !vistos.has(x.r + '|' + x.d) && vistos.add(x.r + '|' + x.d))
    .sort((a, b) => a.d.localeCompare(b.d)).slice(-MAX_FEITOS);
  const comLote = new Set(done.map(x => x.lote)), lotesIds = new Set();
  const lotes = L(R.lotes).map(l => ({ id: S(l.id, 60), at: S(l.at, 40), tipo: ['lancar', 'pular', 'auto'].includes(l.tipo) ? l.tipo : 'lancar', n: Number.isInteger(l.n) && l.n >= 0 ? l.n : 0 }))
    .filter(l => l.id && comLote.has(l.id) && !lotesIds.has(l.id) && lotesIds.add(l.id)).slice(-MAX_LOTES);
  return { recur: { rules, done, lotes } };
}
/** Monta uma regra nova a partir do formulário (valida igual ao cofre). */
export const novaRegra = x => regra({ ...x, id: x.id || novoId() });

/* ---------- Datas ---------- */
const pad = n => String(n).padStart(2, '0');
const ms = iso => Date.parse(iso + 'T00:00:00Z');
export const somaDias = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const fimMes = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Data no mês; dia 31 vira o último dia nos meses curtos (e 29/02 vira 28/02 fora dos anos bissextos). */
const dataMes = (y, m, d) => `${y}-${pad(m)}-${pad(Math.min(d, fimMes(y, m)))}`;
export const diaSemana = iso => new Date(ms(iso)).getUTCDay();
/**
 * Data do N-ésimo dia útil do mês (n de 1 a 10), contando o sábado e pulando domingo e feriado nacional, como no prazo do salário (CLT, art. 459, §1º).
 * n = −1: último dia útil do mês, de segunda a sexta (sem feriado nacional).
 */
export const diaUtilDoMes = (y, m, n) => n < 0 ? ultimoDiaUtil(y, m) : nDiaUtil(y, m, n, { sabado: true });

/** Ocorrências da regra entre `de` e `ate` (inclusive): [{ date, k }], k = número da vez (1 = primeira). */
export function ocorrencias(r, de, ate) {
  const out = [], [y0, m0, d0] = r.start.split('-').map(Number), max = r.endKind === 'vezes' ? r.times : Infinity, fim = r.endKind === 'data' ? r.end : '9999-12-31';
  for (let i = 0, k = 0; i < 6000 && k < max; i++) {
    let d;
    if (r.freq === 'semanal') d = somaDias(r.start, 7 * i);
    else if (r.freq === 'anual') d = dataMes(y0 + i, m0, d0);
    else { const t = y0 * 12 + m0 - 1 + i, y = Math.floor(t / 12), m = t % 12 + 1; d = r.util ? diaUtilDoMes(y, m, r.util) || dataMes(y, m, r.day) : dataMes(y, m, r.day); if (d < r.start) continue; }
    if (d > fim || d > ate) break;
    k++; if (d >= de) out.push({ date: d, k });
  }
  return out;
}
/** Período de cada ocorrência: uma por mês (mensal), por ano (anual) ou por data (semanal). Evita lançar duas vezes no mesmo mês se a regra mudar de dia. */
export const periodo = (r, d) => r.freq === 'mensal' ? d.slice(0, 7) : r.freq === 'anual' ? d.slice(0, 4) : d;
const feitos = recur => { const por = new Map(recur.rules.map(r => [r.id, r])), s = new Set(); for (const x of recur.done) { const r = por.get(x.r); if (r) s.add(r.id + '|' + periodo(r, x.d)); } return s; };
/** Lançamento que a regra gera numa ocorrência (parcelas com "x/n" na descrição). */
export function item(r, o) {
  return { rule: r.id, date: o.date, k: o.k, n: r.parc, desc: r.parc ? `${r.desc} ${o.k}/${r.parc}` : r.desc, amount: r.amount + (r.parc && o.k === 1 ? r.ajuste : 0), cat: r.cat, account: r.account || 'Manual', auto: r.auto };
}
/** O que já venceu (até hoje, no último ano) e ainda não foi lançado, pulado nem achado no extrato. */
export function prontos(state, hoje) {
  const recur = state.recur, f = feitos(recur), de = somaDias(hoje, -JANELA), out = [];
  for (const r of recur.rules) for (const o of ocorrencias(r, r.start > de ? r.start : de, hoje)) if (!f.has(r.id + '|' + periodo(r, o.date))) out.push(item(r, o));
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.desc.localeCompare(b.desc)).slice(0, 300);
}
/** Previsão: o que as regras vão lançar depois de hoje até `dias` à frente. */
export function previsao(state, hoje, dias = 30) {
  const f = feitos(state.recur), ate = somaDias(hoje, dias), de = somaDias(hoje, 1), out = [];
  for (const r of state.recur.rules) for (const o of ocorrencias(r, de, ate)) if (!f.has(r.id + '|' + periodo(r, o.date))) out.push(item(r, o));
  out.sort((a, b) => a.date.localeCompare(b.date) || a.desc.localeCompare(b.desc));
  return { itens: out, entra: out.filter(i => i.amount > 0).reduce((a, i) => a + i.amount, 0), sai: out.filter(i => i.amount < 0).reduce((a, i) => a - i.amount, 0) };
}
/** Próxima data da regra depois de hoje, ou '' se terminou. */
export const proxima = (r, hoje) => ocorrencias(r, somaDias(hoje, 1), '2099-12-31').slice(0, 1)[0]?.date || '';
export const terminou = (r, hoje) => !proxima(r, hoje);

/* ---------- Evitar duplicar com o extrato ---------- */
const palavras = k => k.split(' ').filter(w => w.length >= 4);
const simples = d => String(d ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Descrições parecidas: mesma identidade, uma dentro da outra ou uma palavra de 4+ letras em comum. */
export function parecido(a, b) {
  if (!a || !b) return false;
  if (a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) return true;
  const pb = new Set(palavras(b)); return palavras(a).some(w => pb.has(w));
}
/** Para cada item, procura no mesmo mês um lançamento com o mesmo sinal, valor a ±2% e descrição parecida que ainda não esteja ligado a outra ocorrência. Marca item.extrato. */
export function encontraExtrato(state, itens, chave = simples) {
  const usados = new Set(state.recur.done.map(x => x.tx).filter(Boolean)), cache = new Map(), k = d => { if (!cache.has(d)) cache.set(d, chave(d)); return cache.get(d); };
  for (const it of itens) {
    it.extrato = null;
    const ym = it.date.slice(0, 7), tol = Math.max(1, Math.round(Math.abs(it.amount) * 0.02)), alvo = k(it.desc);
    const c = state.tx.filter(t => !usados.has(t.id) && t.date.startsWith(ym) && Math.sign(t.amount) === Math.sign(it.amount) && Math.abs(t.amount - it.amount) <= tol && parecido(k(t.desc), alvo))
      .sort((a, b) => Math.abs(a.amount - it.amount) - Math.abs(b.amount - it.amount) || Math.abs(ms(a.date) - ms(it.date)) - Math.abs(ms(b.date) - ms(it.date)))[0];
    // Barreira única de duplicados: o mesmo gasto lançado à mão, falando ou colado também conta (só os prováveis; os "talvez" vão para Revisar duplicados).
    const d = c ? null : procuraParecidos(state, { date: it.date, desc: it.desc, amount: it.amount, account: it.account || 'Manual', src: 'auto' }, { ignorar: usados }).find(p => p.nivel === 'certo' || p.nivel === 'provavel')?.tx;
    const e = c || d;
    if (e) { it.extrato = { id: e.id, desc: e.desc, date: e.date, amount: e.amount, account: e.account, origem: origem(e) }; usados.add(e.id); }
  }
  return itens;
}

/* ---------- Lançar, pular e desfazer ---------- */
const catValida = (state, cat, amount) => ESPECIAIS.includes(cat) || (state.centers || []).some(c => c.id === cat) ? cat : amount > 0 ? '_receita' : 'outros';
const ainda = (state, itens) => { const f = feitos(state.recur), por = new Map(state.recur.rules.map(r => [r.id, r])); return itens.filter(i => por.has(i.rule) && !f.has(i.rule + '|' + periodo(por.get(i.rule), i.date))); };
const fechaLote = (state, tipo, n, lote) => { state.recur.lotes = [...state.recur.lotes, { id: lote, at: new Date().toISOString(), tipo, n }].slice(-MAX_LOTES); };
/** Lança os itens no estado. Os que já vieram no extrato só são marcados (a não ser com `forca`). Devolve { lancados, extrato, lote }. */
export function lancar(state, itens, { chave, tipo = 'lancar', forca = false, hoje } = {}) {
  const lista = ainda(state, itens); if (!forca) encontraExtrato(state, lista, chave);
  const lote = novoId(), lancados = [], extrato = [];
  for (const it of lista) {
    if (!forca && it.extrato) { state.recur.done.push({ r: it.rule, d: it.date, st: 'extrato', tx: it.extrato.id, lote }); extrato.push(it); continue; }
    const t = { id: novoId(), date: it.date, desc: it.desc.slice(0, 300), amount: it.amount, cat: catValida(state, it.cat, it.amount), account: it.account || 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'auto' };
    state.tx.push(t); state.recur.done.push({ r: it.rule, d: it.date, st: 'lancado', tx: t.id, lote }); lancados.push(it);
  }
  if (lista.length) fechaLote(state, tipo, lista.length, lote);
  if (hoje) limpa(state.recur, hoje);
  return { lancados, extrato, lote: lista.length ? lote : '' };
}
/** Pula as ocorrências (não lança nada neste mês). */
export function pular(state, itens) {
  const lista = ainda(state, itens), lote = novoId();
  for (const it of lista) state.recur.done.push({ r: it.rule, d: it.date, st: 'pulado', tx: '', lote });
  if (lista.length) fechaLote(state, 'pular', lista.length, lote);
  return { n: lista.length, lote: lista.length ? lote : '' };
}
/** Desfaz um lote (o último, se não disser qual): tira os lançamentos criados e devolve as ocorrências para a lista. */
export function desfazer(state, id) {
  const R = state.recur, l = id ? R.lotes.find(x => x.id === id) : R.lotes.at(-1); if (!l) return null;
  const meus = R.done.filter(x => x.lote === l.id), criados = new Set(meus.filter(x => x.st === 'lancado').map(x => x.tx));
  const antes = state.tx.length; state.tx = state.tx.filter(t => !criados.has(t.id));
  R.done = R.done.filter(x => x.lote !== l.id); R.lotes = R.lotes.filter(x => x.id !== l.id);
  return { tipo: l.tipo, ocorrencias: meus.length, removidos: antes - state.tx.length };
}
/** Esquece marcas antigas (fora da janela, não voltam para a lista de prontos). */
export function limpa(recur, hoje) { const corte = somaDias(hoje, -GUARDA); recur.done = recur.done.filter(x => x.d >= corte).slice(-MAX_FEITOS); const ls = new Set(recur.done.map(x => x.lote)); recur.lotes = recur.lotes.filter(l => ls.has(l.id)); }
/** Exclui a regra e as marcas dela. Os lançamentos já feitos continuam. */
export function excluirRegra(state, id) { const R = state.recur; R.rules = R.rules.filter(r => r.id !== id); R.done = R.done.filter(x => x.r !== id); const ls = new Set(R.done.map(x => x.lote)); R.lotes = R.lotes.filter(l => ls.has(l.id)); }

/* ---------- Compra parcelada ---------- */
/** Divide a compra: valor de cada parcela e o ajuste de centavos na primeira (ex.: 1.000,00 em 3 = 333,34 + 333,33 + 333,33). */
export function divideParcelas(total, n) { const p = Math.trunc(total / n); return { parcela: p, ajuste: total - p * n }; }

/* ---------- Textos ---------- */
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataBr = iso => iso.split('-').reverse().join('/');
/** "no 5º dia útil (o sábado conta; domingo e feriado, não)" ou "no último dia útil". */
export const quandoUtil = n => n < 0 ? 'no último dia útil (de segunda a sexta, sem feriado)' : `no ${n}º dia útil (o sábado conta; domingo e feriado, não)`;
/** "Todo mês, no dia 5", "Toda semana, na segunda-feira", "Todo ano, em 15 de março", com o fim. */
export function descreve(r) {
  const quando = r.freq === 'semanal' ? `Toda semana, na ${SEMANA[diaSemana(r.start)]}`.replace('na domingo', 'no domingo').replace('na sábado', 'no sábado')
    : r.freq === 'anual' ? `Todo ano, em ${+r.start.slice(8, 10)} de ${MESES[+r.start.slice(5, 7) - 1]}` : r.util ? `Todo mês, ${quandoUtil(r.util)}`
    : `Todo mês, no dia ${r.day}${r.day > 28 ? ' (ou no último dia, nos meses mais curtos)' : ''}`;
  const fim = r.parc ? `${r.parc} parcelas` : r.endKind === 'data' ? `até ${dataBr(r.end)}` : r.endKind === 'vezes' ? `${r.times} ${r.times === 1 ? 'vez' : 'vezes'}` : 'sem data para acabar';
  return `${quando}, ${fim}. Começa em ${dataBr(r.start)}.`;
}

/* ---------- Reajuste de contrato (aluguel, plano de saúde) ---------- */
/** Regras que podem ser ligadas a um contrato: mensais, sem parcelas. */
export const ligavel = r => !!r && r.freq === 'mensal' && !r.parc;
/**
 * Aplica um valor novo numa regra mensal a partir de `data` ('AAAA-MM-DD'), sem mexer no que já foi lançado:
 * a regra antiga termina na véspera e uma continuação igual, com o valor novo, começa em `data`.
 * Se a regra antiga já lançou (ou pulou) o mês de `data`, a continuação começa no mês seguinte (a diferença desse mês é retroativo).
 * `valor` em centavos, positivo: o sinal (entra ou sai) continua o da regra. Devolve o que é preciso para desfazer, ou lança erro.
 */
export function reajustaRegra(state, id, data, valor) {
  const R = state.recur, r = R?.rules.find(x => x.id === id);
  if (!ligavel(r)) throw new Error('O lançamento automático ligado não foi encontrado ou não é mensal.');
  if (!D(data) || !(Number.isSafeInteger(valor) && valor > 0)) throw new Error('Confira a data e o valor novo.');
  const amount = Math.sign(r.amount) * valor;
  const ultimo = R.done.filter(x => x.r === id).map(x => x.d).sort().at(-1) || '';
  let desde = data;
  if (ultimo && ultimo.slice(0, 7) >= data.slice(0, 7)) { const [y, m] = ultimo.slice(0, 7).split('-').map(Number); desde = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`; }
  if (r.start >= desde) { const info = { modo: 'valor', id, amount: r.amount, desde }; r.amount = amount; return info; }
  const antes = { endKind: r.endKind, end: r.end, times: r.times };
  // Fim da continuação: a mesma data de fim; se acabava depois de N vezes, a data da última vez.
  let endKind = '', end = '';
  if (r.endKind === 'data') { endKind = 'data'; end = r.end; } else if (r.endKind === 'vezes') { end = ocorrencias(r, r.start, '2099-12-31').at(-1)?.date || ''; endKind = end ? 'data' : ''; }
  if (endKind === 'data' && end < desde) throw new Error('O lançamento automático ligado já terminou antes dessa data.');
  if (R.rules.length >= MAX_REGRAS) throw new Error(`O limite é de ${MAX_REGRAS} lançamentos automáticos.`);
  const nova = novaRegra({ ...r, id: '', amount, start: desde, endKind, end, times: 0 });
  if (!nova) throw new Error('Não deu para criar a continuação do lançamento automático.');
  r.endKind = 'data'; r.end = somaDias(desde, -1); r.times = 0;
  R.rules.push(nova);
  return { modo: 'regra', id, nova: nova.id, desde, antes };
}
/** Desfaz reajustaRegra: tira a continuação (os lançamentos já feitos ficam) e devolve a regra antiga como era. */
export function desfazReajusteRegra(state, info) {
  const R = state.recur, r = info && R?.rules.find(x => x.id === info.id); if (!r) return false;
  if (info.modo === 'valor') { r.amount = info.amount; return true; }
  if (info.nova) excluirRegra(state, info.nova);
  Object.assign(r, info.antes);
  return true;
}
