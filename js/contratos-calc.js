// "Aluguel e plano de saúde": motor comum de reajuste de contrato (aniversário, 12 meses de um índice, teto, retroativo, intervalo mínimo de 1 ano)
// e a chave de estado `contratos` = { aluguel: [...], saude: {...}, prefs }. Puro (sem DOM), testável no Node.
// Valores em CENTAVOS; datas 'AAAA-MM-DD'; meses 'AAAA-MM'. Tudo é estimativa: o que vale é o contrato.
// As funções daqui são declarações (function), não constantes: aluguel-calc.js e saude-calc.js importam este arquivo e são importados por ele.
import { ehData, diasNoMes } from './datas-calc.js';
import * as AL from './aluguel-calc.js';
import * as SA from './saude-calc.js';

export { AL as aluguel, SA as saude };

/* ---------- Datas ---------- */
const z = n => String(n).padStart(2, '0');
const msUTC = d => Date.parse(d + 'T00:00:00Z');
export function hojeLocal(d = new Date()) { return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
export function ehMes(v) { return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '1950-01' && v <= '2099-12'; }
export function somaMes(m, n) { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${z(t % 12 + 1)}`; }
/** Meses de `a` até `b` ('AAAA-MM'): 2026-05 → 2026-07 = 2. */
export function difMes(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)); }
export function diasEntre(a, b) { return Math.round((msUTC(b) - msUTC(a)) / 864e5); }
export function somaDiasData(d, n) { return new Date(msUTC(d) + n * 864e5).toISOString().slice(0, 10); }
/** Mesmo dia e mês no ano `ano`; 29/02 vira 28/02 fora do ano bissexto. */
export function noAno(d, ano) { const m = +d.slice(5, 7); return `${ano}-${z(m)}-${z(Math.min(+d.slice(8, 10), diasNoMes(ano, m)))}`; }
export function somaAnos(d, n) { return noAno(d, +d.slice(0, 4) + n); }
/** Soma meses a uma data; o dia fica no último do mês quando o mês é mais curto. */
export function somaMesesData(d, n) { const m = somaMes(d.slice(0, 7), n), y = +m.slice(0, 4), mm = +m.slice(5, 7); return `${m}-${z(Math.min(+d.slice(8, 10), diasNoMes(y, mm)))}`; }
/**
 * Aniversários de um contrato que começou em `inicio`: o último que já chegou (até `hoje`) e o próximo (depois de `hoje`).
 * O primeiro aniversário é 1 ano depois do início. Sem início válido: ''.
 */
export function aniversarios(inicio, hoje) {
  if (!ehData(inicio) || !ehData(hoje)) return { ultimo: '', proximo: '' };
  const y0 = +inicio.slice(0, 4) + 1; let ultimo = '', proximo = '';
  for (let y = Math.max(y0, +hoje.slice(0, 4) - 1); y <= Math.max(y0, +hoje.slice(0, 4) + 1); y++) {
    const a = noAno(inicio, y); if (a <= hoje) ultimo = a; else if (!proximo) proximo = a;
  }
  return { ultimo, proximo };
}

/* ---------- Índice de 12 meses ---------- */
/** Junta variações mensais (%) em % acumulado (produto composto). */
export function acumula(pcts) { return (pcts.reduce((f, v) => f * (1 + v / 100), 1) - 1) * 100; }
/** Os 12 meses que contam para o reajuste: terminam no mês anterior ao do aniversário. Aniversário em 10/01/2027 → jan/2026 a dez/2026. */
export function janela12(aniv) { const ate = somaMes(aniv.slice(0, 7), -1); return { de: somaMes(ate, -11), ate }; }
/**
 * Percentual de 12 meses. `lista`: [{ ym, valor }] (variação mensal em %).
 * Exato: os 12 meses da janela estão todos na lista. Se faltar um, devolve null (nada é inventado), a não ser com `previa`:
 * aí usa os 12 meses seguidos mais recentes já divulgados antes do fim da janela, marcados como prévia (exato: false).
 */
export function pct12(lista, aniv, { previa = false } = {}) {
  const por = new Map();
  for (const x of Array.isArray(lista) ? lista : []) if (x && ehMes(x.ym) && Number.isFinite(x.valor) && x.valor > -50 && x.valor < 50) por.set(x.ym, x.valor);
  const J = janela12(aniv), meses = m0 => Array.from({ length: 12 }, (_, i) => somaMes(m0, i));
  const exatos = meses(J.de);
  if (exatos.every(m => por.has(m))) return { pct: acumula(exatos.map(m => por.get(m))), exato: true, de: J.de, ate: J.ate };
  if (!previa) return null;
  const ult = [...por.keys()].filter(m => m <= J.ate).sort().at(-1); if (!ult) return null;
  const ms = meses(somaMes(ult, -11)); if (!ms.every(m => por.has(m))) return null;
  return { pct: acumula(ms.map(m => por.get(m))), exato: false, de: ms[0], ate: ult };
}
/** Valor novo em centavos. Índice negativo: 'manter' (padrão) deixa o valor como está; 'aplicar' reduz. */
export function novoValor(valor, pct, negativo = 'manter') {
  if (!(valor > 0) || !Number.isFinite(pct)) return valor;
  if (pct < 0 && negativo !== 'aplicar') return valor;
  return Math.round(valor * (1 + pct / 100));
}
/** Percentual de um valor para outro (antes → depois). */
export function variacao(antes, depois) { return antes > 0 ? (depois / antes - 1) * 100 : 0; }
/** Reajuste com intervalo menor que 1 ano não vale (Lei 10.192/2001, art. 2º, §1º). `base`: data do último reajuste ou do início. */
export function podeReajustar(base, data) { return ehData(base) && ehData(data) && data >= somaAnos(base, 1); }
/** "6,17%" com sinal opcional. */
export function fmtPct(p, sinal = false) { const s = Math.abs(p).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; return sinal ? (p < 0 ? '−' : '+') + s : (p < 0 ? '−' : '') + s; }

/* ---------- Retroativo ---------- */
/**
 * Reajuste que chega atrasado: os meses do aniversário até o mês anterior à primeira cobrança com o valor novo foram pagos com o valor antigo.
 * aniv e cobranca: 'AAAA-MM'. Devolve { meses, porMes, total, lista: ['AAAA-MM', ...] }.
 */
export function retroativo({ antes, depois, aniv, cobranca }) {
  if (!ehMes(aniv) || !ehMes(cobranca)) return { meses: 0, porMes: 0, total: 0, lista: [] };
  const n = Math.max(0, Math.min(36, difMes(aniv, cobranca))), porMes = Math.max(0, (depois || 0) - (antes || 0));
  return { meses: n, porMes, total: n * porMes, lista: Array.from({ length: n }, (_, i) => somaMes(aniv, i)) };
}

/* ---------- Estado (chave `contratos`) ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export function contratosVazio() { return { aluguel: [], saude: SA.saudeVazio(), prefs: { avisar: true } }; }
/** Valida a chave `contratos`: { aluguel: [contratos], saude: { plano, pessoas, reembolsos, tetos }, prefs: { avisar } }. */
export function normaliza(src) {
  const x = O(O(src).contratos);
  if (x.demo === true) return { contratos: contratosVazio() };
  return { contratos: { aluguel: AL.normalizaLista(x.aluguel), saude: SA.normalizaSaude(x.saude), prefs: { avisar: O(x.prefs).avisar !== false } } };
}
/** O estado do módulo, criado se faltar. */
export function estado(state) {
  const c = state.contratos;
  return c && Array.isArray(c.aluguel) && c.saude && c.prefs ? c : (state.contratos = normaliza({ contratos: c }).contratos);
}

/* ---------- Lembretes do aparelho ---------- */
/**
 * Lembretes de `de` a `ate`: reajuste e fim do contrato do aluguel (tipos 'reajuste' e 'aluguel') e plano de saúde (tipo 'saude':
 * mês do aniversário, mudança de faixa de idade e prazo do reembolso). No modo discreto, sem valores; no plano, sem a palavra "saúde".
 * Cada um: { tipo, data, titulo, texto, tela: 'contratos', tag }. Nada se o interruptor da tela estiver desligado.
 */
export function lembretes(state, de, ate, { discreto = false, hoje } = {}) {
  const c = state?.contratos; if (!c || O(c.prefs).avisar === false || !ehData(de) || !ehData(ate)) return [];
  const out = [];
  try { out.push(...AL.lembretes(c.aluguel || [], de, ate, { discreto, hoje: hoje || de })); } catch { /* dado estranho não derruba */ }
  try { out.push(...SA.lembretes(c.saude || {}, de, ate, { discreto, hoje: hoje || de })); } catch { /* idem */ }
  const vistos = new Set();
  return out.filter(l => l.data >= de && l.data <= ate && !vistos.has(l.tag) && vistos.add(l.tag)).sort((a, b) => a.data.localeCompare(b.data) || a.tag.localeCompare(b.tag));
}
