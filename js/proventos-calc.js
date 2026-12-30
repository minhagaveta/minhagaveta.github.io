// Cálculos e dados de: proventos (dividendos, JCP, rendimentos de FII, amortização). Puro (sem DOM), testável no Node.
import { parseMoney, parseDate, parseCSV, decodeText, plain } from './parsers.js';
import { readXlsx } from './xlsx.js';

export const KINDS = { dividendo: 'Dividendo', jcp: 'JCP', rendimento: 'Rendimento', amortizacao: 'Amortização' };
export const MAX_PROV = 5000;
const S = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v > 0 && v < 1e12 ? v : 0;
const Q = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9 ? Math.round(v * 1e6) / 1e6 : 0;
const TK = v => S(v, 30).toUpperCase().replace(/[^A-Z0-9 .&-]/g, '').trim();
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

/** Valida as chaves deste módulo: dividends, provImports (para desfazer) e provCfg (preços de cota e premissas). */
export function normaliza(o) {
  const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
  const dividends = L(o.dividends).map(d => ({ id: S(d.id, 60) || crypto.randomUUID(), date: D(d.date), ticker: TK(d.ticker), kind: KINDS[d.kind] ? d.kind : 'dividendo', value: V(d.value), qty: Q(d.qty), ...(S(d.importId, 60) && { importId: S(d.importId, 60) }), ...(d.demo === true && { demo: true }) }))
    .filter(d => d.date && d.ticker && d.value).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(-MAX_PROV);
  const provImports = L(o.provImports).map(i => ({ id: S(i.id, 60), file: S(i.file, 160), at: S(i.at, 40), count: Number.isSafeInteger(i.count) && i.count >= 0 ? i.count : 0 })).filter(i => i.id).slice(-50);
  const c = obj(o.provCfg), sim = obj(c.sim), pct = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
  const fii = Object.fromEntries(Object.entries(obj(c.fii)).map(([k, x]) => [TK(k), obj(x)]).filter(([k]) => k).slice(0, 200)
    .map(([k, x]) => [k, { preco: V(x.preco), cotas: Q(x.cotas), rend: typeof x.rend === 'number' && x.rend > 0 && x.rend < 1e9 ? Math.round(x.rend * 1e4) / 1e4 : 0 }]).filter(([, x]) => x.preco || x.cotas || x.rend));
  const provCfg = { fii, sim: { aporte: V(sim.aporte), taxa: pct(sim.taxa, 10), anos: Number.isInteger(sim.anos) && sim.anos >= 1 && sim.anos <= 50 ? sim.anos : 10, base: V(sim.base) } };
  return { dividends, provImports, provCfg };
}

/* ---------- Datas ---------- */
const iso = hoje => typeof hoje === 'string' ? hoje.slice(0, 10) : new Date(hoje - hoje.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const somaMes = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const difMes = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };
const renda = d => d.kind !== 'amortizacao';

/* ---------- Leitura da Movimentação da B3 ---------- */
/** "MXRF11 - MAXI RENDA FUNDO..." vira MXRF11. Sem código de negociação, fica o começo do nome. */
export function tickerDe(produto) {
  const s = String(produto ?? '').trim(), p = s.split(/\s+-\s+/)[0].replace(/\s+/g, '').toUpperCase();
  if (/^[A-Z]{4}\d{1,2}[A-Z]?$/.test(p)) return p;
  return TK(s.split(/\s+-\s+/)[0]) || TK(s);
}
const tipo = m => { const p = plain(m); return /^rendimento$/.test(p) ? 'rendimento' : /^dividendo$/.test(p) ? 'dividendo' : /^juros sobre capital proprio$/.test(p) ? 'jcp' : /^amortizacao$/.test(p) ? 'amortizacao' : ''; };
const COLS = { es: c => c.includes('entrada') && c.includes('saida'), data: c => /^data/.test(c), mov: c => /^(movimentacao|tipo de movimentacao|evento|tipo de evento)$/.test(c), prod: c => /^(produto|ativo|codigo de negociacao)$/.test(c), inst: c => /^instituicao/.test(c), qtd: c => /^(quantidade|qtd|qtde)/.test(c), val: c => /^valor/.test(c) };

/** Acha o cabeçalho (sem acento, em qualquer ordem, com linhas antes) e lê as linhas de proventos. */
export function lerMovimentacao(rows) {
  for (let r = 0; r < Math.min(40, rows.length); r++) {
    const hd = rows[r].map(plain), col = {};
    for (const k in COLS) col[k] = hd.findIndex(COLS[k]);
    const vo = hd.findIndex(c => /^valor da operacao/.test(c)); if (vo >= 0) col.val = vo;
    if (col.data < 0 || col.mov < 0 || col.prod < 0 || col.val < 0) continue;
    const itens = [], ignoradas = {}; let semValor = 0, debito = 0;
    for (const row of rows.slice(r + 1)) {
      if (!row.some(c => String(c ?? '').trim())) continue;
      const mov = String(row[col.mov] ?? '').trim(), k = tipo(mov);
      if (!k) { const n = mov || 'Sem tipo'; ignoradas[n] = (ignoradas[n] || 0) + 1; continue; }
      if (col.es >= 0 && /^(debito|saida)/.test(plain(row[col.es]))) { debito++; continue; }
      const date = parseDate(row[col.data]), value = parseMoney(row[col.val]), ticker = tickerDe(row[col.prod]);
      if (!date || !ticker || !(value > 0)) { semValor++; continue; }
      const q = col.qtd >= 0 ? parseMoney(row[col.qtd]) : null;
      itens.push({ date, ticker, kind: k, value, qty: q > 0 ? q / 100 : 0, inst: col.inst >= 0 ? String(row[col.inst] ?? '').trim().slice(0, 120) : '' });
    }
    return { itens, ignoradas, semValor, debito };
  }
  return null;
}

/** Lê XLSX ou CSV da Movimentação. Lança erro com texto para leigos se não reconhecer. */
export async function lerArquivo(bytes) {
  if (!bytes?.length) throw new Error('O arquivo está vazio.');
  if (bytes.length > 10 * 1024 * 1024) throw new Error('O arquivo passa de 10 MB. Exporte um período menor.');
  const sig = String.fromCharCode(...bytes.subarray(0, 4));
  if (sig === '%PDF') throw new Error('PDF não é aceito. Na Área do Investidor da B3, baixe a Movimentação em Excel.');
  if (sig === '\xd0\xcf\x11\xe0') throw new Error('Planilha no formato antigo do Excel (.xls). Abra no Google Planilhas ou no Excel e salve como .xlsx ou .csv.');
  const folhas = sig.startsWith('PK') ? (await readXlsx(bytes)).map(f => f.rows) : [parseCSV(decodeText(bytes))];
  for (const rows of folhas) { const r = lerMovimentacao(rows); if (r) return r; }
  throw new Error('Não encontrei as colunas da Movimentação da B3 (Data, Movimentação, Produto e Valor da Operação). Confira se é o relatório de Movimentação, e não o de Posição.');
}

/* ---------- Repetidos: data + ticker + tipo + valor + ocorrência ---------- */
export const chave = d => [d.date, d.ticker, d.kind, d.value].join('|');
/** Marca `dup` nos itens que já estão no estado. Duas linhas iguais no mesmo arquivo contam como duas. */
export function marcaRepetidos(existentes, itens) {
  const tem = new Map(); for (const d of existentes) tem.set(chave(d), (tem.get(chave(d)) || 0) + 1);
  const visto = new Map();
  return itens.map(i => { const k = chave(i), n = (visto.get(k) || 0) + 1; visto.set(k, n); return { ...i, dup: n <= (tem.get(k) || 0) }; });
}

/* ---------- Renda ---------- */
/** Janela dos últimos 12 meses completos (antes do mês de hoje). Com histórico menor, conta a partir do primeiro provento. */
function janela(dividends, hoje, ticker) {
  const cur = iso(hoje).slice(0, 7), lista = dividends.filter(d => renda(d) && (!ticker || d.ticker === ticker));
  if (!lista.length) return null;
  const primeiro = lista.reduce((m, d) => d.date < m ? d.date : m, '9999').slice(0, 7);
  if (primeiro >= cur) return { de: cur, ate: cur, n: 1, lista }; // só há proventos neste mês: usa o próprio mês
  const de = difMes(primeiro, cur) > 12 ? somaMes(cur, -12) : primeiro, ate = somaMes(cur, -1);
  return { de, ate, n: difMes(de, ate) + 1, lista };
}
/** Renda passiva média por mês, em centavos: dividendos, JCP e rendimentos dos últimos 12 meses completos, sem amortização. */
export function rendaMensalMedia(dividends, hoje = new Date()) {
  const j = janela(dividends || [], hoje); if (!j) return 0;
  return Math.round(j.lista.filter(d => d.date.slice(0, 7) >= j.de && d.date.slice(0, 7) <= j.ate).reduce((a, d) => a + d.value, 0) / j.n);
}
/** Meses usados na média, para explicar na tela. */
export const janelaMedia = (dividends, hoje = new Date()) => { const j = janela(dividends || [], hoje); return j && { de: j.de, ate: j.ate, n: j.n }; };

/** Últimos n meses (inclui o atual): renda (sem amortização), parte em JCP e amortização. */
export function porMes(dividends, hoje = new Date(), n = 12) {
  const cur = iso(hoje).slice(0, 7), out = Array.from({ length: n }, (_, i) => ({ ym: somaMes(cur, i - n + 1), renda: 0, jcp: 0, amort: 0 })), at = Object.fromEntries(out.map(m => [m.ym, m]));
  for (const d of dividends) { const m = at[d.date.slice(0, 7)]; if (!m) continue; if (d.kind === 'amortizacao') m.amort += d.value; else { m.renda += d.value; if (d.kind === 'jcp') m.jcp += d.value; } }
  return out;
}
/** Total por ativo num ano, separado por natureza. */
export function porAtivoAno(dividends, ano) {
  const m = new Map();
  for (const d of dividends) {
    if (d.date.slice(0, 4) !== String(ano)) continue;
    const x = m.get(d.ticker) || { ticker: d.ticker, isento: 0, jcp: 0, amort: 0, renda: 0 };
    if (d.kind === 'jcp') x.jcp += d.value; else if (d.kind === 'amortizacao') x.amort += d.value; else x.isento += d.value;
    x.renda = x.isento + x.jcp; m.set(d.ticker, x);
  }
  return [...m.values()].sort((a, b) => b.renda + b.amort - a.renda - a.amort);
}
/** Peso de cada ativo na renda dos últimos 12 meses completos (sem amortização). */
export function pesoRenda(dividends, hoje = new Date()) {
  const j = janela(dividends || [], hoje); if (!j) return [];
  const m = new Map(); let tot = 0;
  for (const d of j.lista) { const ym = d.date.slice(0, 7); if (ym < j.de || ym > j.ate) continue; m.set(d.ticker, (m.get(d.ticker) || 0) + d.value); tot += d.value; }
  return [...m].map(([ticker, v]) => ({ ticker, valor: v, mensal: Math.round(v / j.n), pct: tot ? v / tot * 100 : 0 })).sort((a, b) => b.valor - a.valor);
}
export const totalAno = (dividends, ano) => dividends.filter(d => renda(d) && d.date.slice(0, 4) === String(ano)).reduce((a, d) => a + d.value, 0);

/* ---------- Calendário provável ---------- */
/** Pelo histórico dos últimos 24 meses: meses em que cada ativo pagou e o mês provável do próximo pagamento. */
export function calendario(dividends, hoje = new Date()) {
  const cur = iso(hoje).slice(0, 7), ini = somaMes(cur, -24), m = new Map();
  for (const d of dividends) {
    const ym = d.date.slice(0, 7); if (!renda(d) || ym < ini) continue;
    const x = m.get(d.ticker) || { ticker: d.ticker, yms: new Set(), ultimo: '' }; x.yms.add(ym); if (d.date > x.ultimo) x.ultimo = d.date; m.set(d.ticker, x);
  }
  return [...m.values()].filter(x => x.ultimo.slice(0, 7) >= somaMes(cur, -18)).map(x => {
    const meses = [...new Set([...x.yms].map(ym => +ym.slice(5)))].sort((a, b) => a - b), ult12 = [...x.yms].filter(ym => ym >= somaMes(cur, -12) && ym < cur).length;
    const pagouAgora = x.yms.has(cur), mensal = ult12 >= 9;
    let proximo = '';
    for (let k = pagouAgora ? 1 : 0; k <= 12 && !proximo; k++) { const ym = somaMes(cur, k); if (mensal || meses.includes(+ym.slice(5))) proximo = ym; }
    return { ticker: x.ticker, mensal, meses, ultimo: x.ultimo, proximo };
  }).sort((a, b) => a.proximo < b.proximo ? -1 : a.proximo > b.proximo ? 1 : a.ticker < b.ticker ? -1 : 1);
}

/* ---------- Número mágico ---------- */
/** Rendimento médio por cota por mês (centavos, com fração), pelo histórico com quantidade. 0 se não der para saber. */
export function rendPorCota(dividends, ticker, hoje = new Date()) {
  const j = janela(dividends || [], hoje, ticker); if (!j) return 0;
  const na = j.lista.filter(d => d.date.slice(0, 7) >= j.de && d.date.slice(0, 7) <= j.ate), com = na.filter(d => d.qty > 0);
  if (!com.length) return 0;
  const media = com.reduce((a, d) => a + d.value / d.qty, 0) / com.length; // média por pagamento
  return media * na.length / j.n; // vezes pagamentos por mês
}
/** Cotas mais recentes conhecidas pelo histórico de proventos. */
export const ultimaQtd = (dividends, ticker) => { for (let i = dividends.length - 1; i >= 0; i--) if (dividends[i].ticker === ticker && dividends[i].qty > 0) return dividends[i].qty; return 0; };
/** Ativo da carteira com o ticker no nome (os importados da B3 vêm como "MXRF11 - ..."). */
export const ativoDe = (assets, ticker) => (assets || []).find(a => tickerDe(a.name) === ticker || new RegExp(`(^|[^A-Z0-9])${ticker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Z0-9]|$)`).test(String(a.name).toUpperCase()));
/** Quantas cotas fazem o rendimento do mês comprar uma cota nova. */
export function numeroMagico({ cotas = 0, preco = 0, rend = 0 }) {
  if (!(preco > 0) || !(rend > 0)) return null;
  const magico = Math.ceil(preco / rend - 1e-9), falta = Math.max(0, Math.ceil(magico - cotas - 1e-9));
  return { magico, falta, aporte: Math.round(falta * preco), rendaMes: Math.round(cotas * rend), atingiu: falta === 0 };
}

/* ---------- Cobertura das contas ---------- */
export function cobertura(media, bills) {
  const contas = (bills || []).filter(b => b.kind === 'mensal' && b.amount > 0).reduce((a, b) => a + b.amount, 0);
  return { contas, pct: contas ? media / contas * 100 : 0 };
}

/* ---------- Reinvestir x gastar ---------- */
/** base: patrimônio que gera os proventos (centavos); aporte por mês; taxa: proventos % ao mês sobre o patrimônio; anos. Sem valorização nem inflação. */
export function simulaReinvestir({ base = 0, aporte = 0, taxa = 0, anos = 10 }) {
  const r = taxa / 100; let a = base, b = base, gasto = 0;
  for (let m = 0; m < anos * 12; m++) { const pa = a * r, pb = b * r; a += pa + aporte; gasto += pb; b += aporte; }
  return { reinveste: { patrimonio: Math.round(a), renda: Math.round(a * r) }, gasta: { patrimonio: Math.round(b), renda: Math.round(b * r), gasto: Math.round(gasto) }, aportado: Math.round(base + aporte * anos * 12) };
}
