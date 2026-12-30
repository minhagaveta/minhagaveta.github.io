// Taxas de referência (Selic, CDI, IPCA). São dados públicos: o cache fica fora do cofre, no localStorage.
// Fonte: Banco Central, Sistema Gerenciador de Séries Temporais (SGS). Nunca lança erro: sem rede, valem o cache ou os valores de reserva.
import { poupancaAnual, acumula, diasUteis, diasEntre, somaDias } from './rendafixa-calc.js';

const KEY = 'gaveta-taxas', API = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.', LIMITE_MS = 8000;
export const SERIES = { selic: 432, cdi: 4389, ipca12: 13522 };
// Reserva: iguais a js/profile.js MARKET (Copom 09/12/2026; IBGE novembro de 2026). CDI = Selic − 0,10.
const RESERVA = { selic: { valor: 13.75, data: '2026-12-09', fonte: 'Copom (valor guardado no app)' }, cdi: { valor: 13.65, data: '2026-12-09', fonte: 'estimado: Selic menos 0,10 (valor guardado no app)' }, ipca12: { valor: 4.82, data: '2026-11-30', fonte: 'IBGE (valor guardado no app)' } };
const FONTE = { selic: 'Banco Central, meta Selic (série 432)', cdi: 'Banco Central, CDI anualizado (série 4389)', ipca12: 'Banco Central, IPCA em 12 meses (série 13522)' };
const LIMITES = { selic: [0, 100], cdi: [0, 100], ipca12: [-20, 100] };

const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const br = iso => iso.split('-').reverse().join('/');
const iso = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

let cache = null;
function ler() {
  if (cache) return cache;
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); cache = o && typeof o === 'object' ? o : {}; } catch { cache = {}; }
  return cache;
}
const valido = (nome, t) => t && typeof t === 'object' && Number.isFinite(t.valor) && t.valor > LIMITES[nome][0] && t.valor < LIMITES[nome][1] && /^\d{4}-\d{2}-\d{2}$/.test(t.data);

/** Taxa mais recente conhecida: { valor: % ao ano, data: 'AAAA-MM-DD', fonte: texto, reserva: true se é o valor guardado no app }. nome: 'selic' | 'cdi' | 'ipca12' | 'poupanca' */
export function taxaAtual(nome) {
  if (nome === 'poupanca') { const s = taxaAtual('selic'); return { valor: Math.round(poupancaAnual(s.valor) * 100) / 100, data: s.data, fonte: `regra da poupança com a Selic de ${br(s.data)}, sem a TR`, reserva: s.reserva }; }
  if (!RESERVA[nome]) return undefined;
  const c = ler()[nome];
  if (valido(nome, c)) return { valor: c.valor, data: c.data, fonte: FONTE[nome], reserva: false };
  if (nome === 'cdi' && valido('selic', ler().selic)) { const s = ler().selic; return { valor: Math.round((s.valor - 0.1) * 100) / 100, data: s.data, fonte: 'estimado: Selic menos 0,10', reserva: false }; }
  return { ...RESERVA[nome], reserva: true };
}
/** Data em que as taxas foram buscadas pela última vez (ou ''). */
export const buscaEm = () => ler().busca || '';

/** GET com tempo limite. Devolve a lista [{ data, valor }] ou lança. */
async function serie(n, query) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), LIMITE_MS);
  try {
    const r = await fetch(`${API}${n}/dados${query}`, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (!Array.isArray(j)) throw new Error('resposta inesperada');
    return j.map(x => ({ data: iso(x?.data), valor: num(x?.valor) })).filter(x => x.data && Number.isFinite(x.valor));
  } finally { clearTimeout(t); }
}

let andamento = null, falhou = 0;
/** Busca as taxas novas no Banco Central (no máximo uma vez por dia) e guarda no aparelho. Nunca lança erro: devolve true se atualizou. */
export function atualizarTaxas() {
  if (andamento) return andamento;
  if (ler().busca === hoje() || Date.now() - falhou < 10 * 60000 || typeof fetch !== 'function') return Promise.resolve(false);
  andamento = (async () => {
    try {
      const res = await Promise.allSettled(Object.entries(SERIES).map(async ([nome, n]) => [nome, (await serie(n, '/ultimos/1?formato=json')).at(-1)]));
      const novo = { ...ler() }; let ok = false;
      for (const r of res) if (r.status === 'fulfilled') { const [nome, t] = r.value; if (valido(nome, t)) { novo[nome] = { valor: t.valor, data: t.data }; ok = true; } }
      if (!ok) { falhou = Date.now(); return false; }
      novo.busca = hoje(); cache = novo;
      try { localStorage.setItem(KEY, JSON.stringify(novo)); } catch {}
      return true;
    } catch { falhou = Date.now(); return false; } finally { andamento = null; }
  })();
  return andamento;
}

/* ---------- Períodos ---------- */
const memo = new Map();
/** Pede uma série diária em pedaços de até 10 anos (limite da API). */
async function periodo(n, inicio, fim) {
  const out = []; let de = inicio;
  while (de <= fim) {
    const ate = [somaDias(de, 3650), fim].sort()[0];
    out.push(...await serie(n, `?formato=json&dataInicial=${br(de)}&dataFinal=${br(ate)}`)); de = somaDias(ate, 1);
  }
  return out;
}
/**
 * CDI acumulado (%) de `inicio` até o dia anterior a `fim` (datas 'AAAA-MM-DD'), pela série 12 (CDI diário).
 * Devolve { valor, estimado: false, dias } ou, sem rede, { valor, estimado: true } com a taxa atual constante. Nunca lança.
 */
export async function cdiPeriodo(inicio, fim) {
  const ultimo = somaDias(fim, -1), k = 'cdi|' + inicio + '|' + fim;
  if (!(inicio <= ultimo)) return { valor: 0, estimado: false, dias: 0 };
  if (memo.has(k)) return memo.get(k);
  try {
    const l = (await periodo(12, inicio, ultimo)).filter(x => x.data >= inicio && x.data <= ultimo && x.valor > -1 && x.valor < 1);
    if (!l.length) throw new Error('sem dados');
    const r = { valor: acumula(l.map(x => x.valor)), estimado: false, dias: l.length, ate: l.at(-1).data }; memo.set(k, r); return r;
  } catch {
    const cdi = taxaAtual('cdi').valor;
    return { valor: ((1 + cdi / 100) ** (diasUteis(diasEntre(inicio, fim)) / 252) - 1) * 100, estimado: true, taxa: cdi };
  }
}
/**
 * IPCA acumulado (%) dos meses depois do mês de `inicio` até o último divulgado antes de `fim`, pela série 433 (mensal).
 * Devolve { valor, meses, de, ate } (meses pode ser 0) ou null se não deu para buscar. Nunca lança.
 */
export async function ipcaPeriodo(inicio, fim) {
  const k = 'ipca|' + inicio + '|' + fim; if (memo.has(k)) return memo.get(k);
  try {
    const de = inicio.slice(0, 7), l = (await serie(433, `?formato=json&dataInicial=${br(inicio.slice(0, 8) + '01')}&dataFinal=${br(fim)}`)).filter(x => x.data.slice(0, 7) > de && x.data <= fim);
    const r = { valor: acumula(l.map(x => x.valor)), meses: l.length, de: l[0]?.data.slice(0, 7) || '', ate: l.at(-1)?.data.slice(0, 7) || '' }; memo.set(k, r); return r;
  } catch { return null; }
}
