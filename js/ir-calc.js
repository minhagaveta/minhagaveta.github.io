// Cálculos do IR das ações: preço médio, day trade, compensação de prejuízo, DARF e declaração. Puro (sem DOM), testável no Node.
// Fontes conferidas: Receita Federal (gov.br, páginas de Renda Variável e Bolsa de Valores), Lei 11.033/2004 (arts. 2º e 3º), Lei 15.270/2025 e B3 (Bora Investir).
import { parseMoney, parseDate, parseCSV, decodeText, plain } from './parsers.js';
import { readXlsx } from './xlsx.js';

export const CLASSES = { acao: 'Ação', unit: 'Unit', etf: 'ETF', bdr: 'BDR', fii: 'Fundo imobiliário (FII)' };
export const GRUPOS = { comum: 'Operações comuns', day: 'Day trade', fii: 'Fundos imobiliários' };
export const ALIQ = { comum: 0.15, day: 0.20, fii: 0.20 };
export const ISENCAO = 2000000, MINIMO_DARF = 1000, DISPENSA_IRRF = 100; // R$ 20 mil em vendas de ações; DARF a partir de R$ 10; IRRF de até R$ 1 não é retido
export const EVENTOS = { desdobramento: 'Desdobramento', grupamento: 'Grupamento', bonificacao: 'Bonificação' };
export const MAX_TRADES = 20000;
// Ajuda a sugerir a classe dos códigos com final 11. A pessoa sempre pode trocar.
const ETFS = new Set('BOVA11 BOVV11 BOVB11 BOVX11 IVVB11 SMAL11 SMAC11 HASH11 DIVO11 SPXI11 XINA11 GOLD11 NASD11 ECOO11 BBSD11 PIBB11 BRAX11 FIND11 MATB11 ACWI11 EURP11 WRLD11 QBTC11 ETHE11 BITH11 XFIX11 TECK11 SPXR11 NDIV11 BOVS11'.split(' '));
const UNITS = new Set('TAEE11 SANB11 KLBN11 BPAC11 ENGI11 ALUP11 SAPR11 BRBI11 IGTI11 RNEW11 PPLA11 CPLE11 SULA11 TIET11 BIDI11 AMBP11'.split(' '));

const S = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const N = (v, max) => Number.isSafeInteger(v) && v > 0 && v <= max ? v : 0;
const Z = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const porData = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;

/** Código de negociação: maiúsculas; o F do fracionário (PETR4F) vira o código normal. Devolve '' se não for ação, unit, ETF, BDR ou FII. */
export function normTicker(v) {
  let t = String(v ?? '').toUpperCase().replace(/\s+/g, '');
  if (/^[A-Z0-9]{4}\d{1,2}F$/.test(t)) t = t.slice(0, -1);
  return /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t) ? t : '';
}
/** Classe sugerida pelo final do código; a escolha da pessoa (cls) vale mais. */
export function classeDe(ticker, cls = {}) {
  if (CLASSES[cls[ticker]]) return cls[ticker];
  const n = /(\d{1,2})$/.exec(ticker)?.[1];
  if (n === '11') return ETFS.has(ticker) ? 'etf' : UNITS.has(ticker) ? 'unit' : 'fii';
  if (['32', '33', '34', '35', '39'].includes(n)) return 'bdr';
  return 'acao';
}
/** Final 11 pode ser FII, ETF ou unit: a pessoa confirma. */
export const ambiguo = t => /11$/.test(t);

/** Valida as chaves deste módulo: trades (operações), events (desdobramento, grupamento, bonificação) e ir (configurações). */
export function normaliza(o) {
  const src = obj(o);
  const trades = L(src.trades).map(t => ({ id: S(t.id, 60) || crypto.randomUUID(), date: D(t.date), ticker: normTicker(t.ticker), side: t.side === 'V' ? 'V' : 'C', qty: N(t.qty, 1e9), value: N(t.value, 1e13), fees: Z(t.fees, 1e10), inst: S(t.inst, 80).trim(), ...(S(t.imp, 60) && { imp: S(t.imp, 60) }) }))
    .filter(t => t.date && t.ticker && t.qty && t.value).sort(porData).slice(-MAX_TRADES);
  const events = L(src.events).map(e => ({ id: S(e.id, 60) || crypto.randomUUID(), date: D(e.date), ticker: normTicker(e.ticker), kind: EVENTOS[e.kind] ? e.kind : 'desdobramento', from: N(e.from, 1e6), to: N(e.to, 1e6), unitCost: typeof e.unitCost === 'number' && Number.isFinite(e.unitCost) && e.unitCost >= 0 && e.unitCost < 1e9 ? Math.round(e.unitCost * 1e4) / 1e4 : 0 }))
    .filter(e => e.date && e.ticker && e.from && e.to).sort(porData).slice(-500);
  const c = obj(src.ir), p = obj(c.prej);
  const ir = {
    prej: { comum: Z(p.comum, 1e13), day: Z(p.day, 1e13), fii: Z(p.fii, 1e13) },
    cls: Object.fromEntries(Object.entries(obj(c.cls)).map(([k, v]) => [normTicker(k), v]).filter(([k, v]) => k && CLASSES[v]).slice(0, 500)),
    paid: [...new Set(Array.isArray(c.paid) ? c.paid.filter(m => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) : [])].sort().slice(-240),
    imports: L(c.imports).map(i => ({ id: S(i.id, 60), file: S(i.file, 160), at: S(i.at, 40), count: Z(i.count, MAX_TRADES) })).filter(i => i.id).slice(-50),
  };
  return { trades, events, ir };
}

/* ---------- Datas ---------- */
export const somaMes = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'];
/** Feriado nacional de data fixa (20 de novembro é nacional desde 2024). Feriados móveis, como Carnaval e Sexta-feira Santa, não entram. */
export const feriadoFixo = iso => FIXOS.includes(iso.slice(5)) || (iso.slice(5) === '11-20' && +iso.slice(0, 4) >= 2024);
/** Vencimento do DARF de um mês: último dia útil do mês seguinte (sem fim de semana nem feriado nacional fixo). */
export function vencimento(ym) {
  const [y, m] = somaMes(ym, 1).split('-').map(Number), d = new Date(Date.UTC(y, m, 0));
  for (;;) { const iso = d.toISOString().slice(0, 10), w = d.getUTCDay(); if (w !== 0 && w !== 6 && !feriadoFixo(iso)) return iso; d.setUTCDate(d.getUTCDate() - 1); }
}

/* ---------- Custos ---------- */
/** Divide um custo total entre operações, na proporção do valor de cada uma. A soma fecha exatamente com o total. */
export function rateia(valores, total) {
  const soma = valores.reduce((a, v) => a + v, 0); if (!soma || !total) return valores.map(() => 0);
  const brutos = valores.map(v => total * v / soma), base = brutos.map(Math.floor); let resto = total - base.reduce((a, v) => a + v, 0);
  brutos.map((b, i) => [b - base[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (resto > 0) { base[i]++; resto--; } });
  return base;
}

/* ---------- Apuração ---------- */
const vazio = () => ({ vendasAcoes: 0, vendasComum: 0, vendasFii: 0, vendasDay: 0, resAcoes: 0, resOutros: 0, resDay: 0, resFii: 0, irrfDay: 0, ops: 0 });
/** Percorre operações e eventos em ordem. Devolve posições e os totais de cada mês. */
function processa(trades, events, cls) {
  const pos = new Map(), meses = new Map(), avisos = [], dias = [...new Set([...trades, ...events].map(x => x.date))].sort();
  const porDia = new Map(); for (const t of trades) (porDia.get(t.date) || porDia.set(t.date, []).get(t.date)).push(t);
  const evDia = new Map(); for (const e of events) (evDia.get(e.date) || evDia.set(e.date, []).get(e.date)).push(e);
  const P = t => pos.get(t) || pos.set(t, { ticker: t, qty: 0, cost: 0, inst: '' }).get(t);
  for (const d of dias) {
    for (const e of evDia.get(d) || []) {
      const p = pos.get(e.ticker); if (!p || !p.qty) continue;
      if (e.kind === 'bonificacao') { const extra = Math.floor(p.qty * e.to / e.from); p.qty += extra; p.cost += extra * e.unitCost; }
      else { const q = Math.floor(p.qty * e.to / e.from); if (!q) { p.qty = 0; p.cost = 0; } else p.qty = q; } // o custo total não muda
    }
    const ops = porDia.get(d); if (!ops) continue;
    const ym = d.slice(0, 7), m = meses.get(ym) || meses.set(ym, vazio()).get(ym), dtInst = new Map();
    const tickers = new Map(); for (const t of ops) (tickers.get(t.ticker) || tickers.set(t.ticker, []).get(t.ticker)).push(t);
    for (const [tk, lista] of tickers) {
      const c = classeDe(tk, cls), fii = c === 'fii', compras = [], vendas = [];
      const insts = new Map(); for (const t of lista) (insts.get(t.inst) || insts.set(t.inst, []).get(t.inst)).push(t);
      for (const [inst, os] of insts) {
        const B = os.filter(t => t.side === 'C'), V = os.filter(t => t.side === 'V'), qb = B.reduce((a, t) => a + t.qty, 0), qv = V.reduce((a, t) => a + t.qty, 0);
        const custoB = B.reduce((a, t) => a + t.value + t.fees, 0), liqV = V.reduce((a, t) => a + t.value - t.fees, 0), brutoV = V.reduce((a, t) => a + t.value, 0), dt = Math.min(qb, qv);
        m.ops += os.length;
        if (dt > 0) { // day trade: mesma ação, mesmo dia, mesma corretora
          const r = liqV * dt / qv - custoB * dt / qb;
          if (fii) m.resFii += r; else m.resDay += r;
          m.vendasDay += brutoV * dt / qv; dtInst.set(inst, (dtInst.get(inst) || 0) + r);
        }
        if (qb > dt) compras.push({ qty: qb - dt, cost: custoB * (qb - dt) / qb, inst });
        if (qv > dt) vendas.push({ qty: qv - dt, liq: liqV * (qv - dt) / qv, bruto: brutoV * (qv - dt) / qv, inst });
      }
      const p = P(tk);
      for (const b of compras) { p.qty += b.qty; p.cost += b.cost; p.inst = b.inst || p.inst; }
      for (const v of vendas) {
        const cob = Math.min(v.qty, p.qty), medio = p.qty ? p.cost / p.qty : 0;
        if (v.qty > p.qty) avisos.push({ date: d, ticker: tk, falta: v.qty - p.qty });
        const r = v.liq * cob / v.qty - medio * cob; // o que passa da posição fica com resultado zero e gera aviso
        p.cost -= medio * cob; p.qty -= cob; if (!p.qty) p.cost = 0;
        if (fii) { m.resFii += r; m.vendasFii += v.bruto; }
        else { m.vendasComum += v.bruto; if (c === 'acao') { m.vendasAcoes += v.bruto; m.resAcoes += r; } else m.resOutros += r; }
      }
    }
    for (const r of dtInst.values()) if (r > 0) m.irrfDay += Math.round(r * 0.01); // "dedo-duro" de 1% sobre o lucro do day trade
  }
  return { pos, meses, avisos };
}

/** Apuração mensal completa. `dados` = { trades, events, ir } do estado. */
export function apura(dados) {
  const ir = dados.ir || {}, { pos, meses, avisos } = processa(dados.trades || [], dados.events || [], ir.cls || {});
  const prej = { comum: ir.prej?.comum || 0, day: ir.prej?.day || 0, fii: ir.prej?.fii || 0 }, pagos = new Set(ir.paid || []), lista = [], sobraIrrf = {};
  let saldo = 0, ano = '', carry = 0;
  for (const ym of [...meses.keys()].sort()) {
    const x = meses.get(ym);
    if (ym.slice(0, 4) !== ano) { if (ano && saldo) sobraIrrf[ano] = saldo; ano = ym.slice(0, 4); saldo = 0; } // o IRRF que sobra no ano vai para a declaração
    const isento = x.vendasAcoes <= ISENCAO, lucroIsento = isento && x.resAcoes > 0 ? Math.round(x.resAcoes) : 0;
    const res = { comum: Math.round(x.resOutros + (isento ? Math.min(0, x.resAcoes) : x.resAcoes)), day: Math.round(x.resDay), fii: Math.round(x.resFii) };
    const comp = {}, base = {}, antes = { ...prej };
    for (const g of ['comum', 'day', 'fii']) { const r = res[g]; if (r > 0) { comp[g] = Math.min(prej[g], r); base[g] = r - comp[g]; prej[g] -= comp[g]; } else { comp[g] = 0; base[g] = 0; prej[g] -= r; } }
    const irGrupo = { comum: Math.round(base.comum * ALIQ.comum), day: Math.round(base.day * ALIQ.day), fii: Math.round(base.fii * ALIQ.fii) };
    const irDevido = irGrupo.comum + irGrupo.day + irGrupo.fii;
    let irrfComum = Math.round((x.vendasComum + x.vendasFii) * 0.00005); if (irrfComum <= DISPENSA_IRRF) irrfComum = 0; // "dedo-duro" de 0,005%; até R$ 1 não é retido
    saldo += irrfComum + x.irrfDay;
    const carryIn = carry, total = irDevido + carryIn, irrfUsado = Math.min(saldo, total); saldo -= irrfUsado;
    const apagar = total - irrfUsado, darf = apagar >= MINIMO_DARF ? apagar : 0; carry = apagar - darf;
    lista.push({ ym, ops: x.ops, vendas: { acoes: Math.round(x.vendasAcoes), comum: Math.round(x.vendasComum), fii: Math.round(x.vendasFii), day: Math.round(x.vendasDay) }, isento, lucroIsento, res, comp, base, prejAntes: antes, prej: { ...prej }, irGrupo, irDevido,
      irrf: { comum: irrfComum, day: x.irrfDay, usado: irrfUsado, saldo }, carryIn, carryOut: carry, darf, venc: darf ? vencimento(ym) : '', pago: pagos.has(ym) });
  }
  if (ano && saldo) sobraIrrf[ano] = saldo;
  return { meses: lista, pos: [...pos.values()].filter(p => p.qty > 0).sort((a, b) => a.ticker < b.ticker ? -1 : 1), avisos, sobraIrrf, prej, prejInicial: { comum: ir.prej?.comum || 0, day: ir.prej?.day || 0, fii: ir.prej?.fii || 0 } };
}
/** Posição de cada ativo numa data (para Bens e Direitos em 31/12). */
export function posicaoEm(dados, data) {
  const { pos } = processa((dados.trades || []).filter(t => t.date <= data), (dados.events || []).filter(e => e.date <= data), dados.ir?.cls || {});
  return [...pos.values()].filter(p => p.qty > 0).map(p => ({ ...p, cost: Math.round(p.cost) })).sort((a, b) => a.ticker < b.ticker ? -1 : 1);
}
/** Resumo de um ano: meses, isentos, prejuízo no fim do ano e IRRF que sobrou. */
export function resumoAno(r, ano) {
  const ms = r.meses.filter(m => m.ym.startsWith(ano + '-')), ult = [...r.meses].reverse().find(m => m.ym <= ano + '-12');
  return { meses: ms, lucroIsento: ms.reduce((a, m) => a + m.lucroIsento, 0), darf: ms.reduce((a, m) => a + m.darf, 0), aPagar: ms.filter(m => m.darf && !m.pago).reduce((a, m) => a + m.darf, 0),
    prej: ult ? ult.prej : r.prejInicial, irrfSobra: r.sobraIrrf[ano] || 0, carry: ult && ult.ym.startsWith(ano) ? ult.carryOut : 0 };
}

/* ---------- Declaração anual ---------- */
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), real = c => BRL.format(c / 100);
const nome = { acao: ['ação', 'ações'], unit: ['unit', 'units'], etf: ['cota do ETF', 'cotas do ETF'], bdr: ['BDR', 'BDRs'], fii: ['cota do fundo imobiliário', 'cotas do fundo imobiliário'] };
/** Texto sugerido de discriminação para Bens e Direitos. */
export function discriminacao(p, cls = {}) {
  const c = classeDe(p.ticker, cls), [um, varios] = nome[c], q = p.qty.toLocaleString('pt-BR');
  return `${q} ${p.qty === 1 ? um : varios} ${p.ticker}, preço médio ${real(Math.round(p.cost / p.qty))}, custo total ${real(Math.round(p.cost))}${p.inst ? `, custódia na corretora ${p.inst}` : ''}.`.replace(/\.\.$/, '.');
}

/* ---------- Importação da planilha de Negociação da B3 ---------- */
const COL = {
  date: /^data( do)? (negocio|pregao)$|^data$/, side: /^tipo de movimentacao$|^compra\/venda$|^c\/v$|^tipo$/, mercado: /^mercado$/, prazo: /^prazo\/?vencimento$|^prazo$|^vencimento$/,
  inst: /^instituicao$|^corretora$/, ticker: /^codigo de negociacao$|^codigo$|^ativo$|^ticker$/, qty: /^quantidade$|^qtd\.?$|^qtde\.?$/, price: /^preco( unitario)?( \(r\$\))?$/, value: /^valor( total)?( \(r\$\))?$|^valor da operacao$/,
};
/** Lê as linhas da planilha de Negociação. Devolve operações válidas e o que foi ignorado. */
export function lerNegociacao(rows) {
  let hi = -1, c = {};
  for (let r = 0; r < Math.min(30, rows.length) && hi < 0; r++) {
    const h = rows[r].map(plain), m = {};
    h.forEach((x, i) => { for (const k in COL) if (m[k] === undefined && COL[k].test(x)) { m[k] = i; break; } });
    if (m.date !== undefined && m.ticker !== undefined && m.qty !== undefined && m.side !== undefined && (m.value !== undefined || m.price !== undefined)) { hi = r; c = m; }
  }
  if (hi < 0) throw new Error('Não encontrei as colunas da planilha de Negociação da B3 (Data do Negócio, Tipo de Movimentação, Código de Negociação, Quantidade e Valor).');
  const trades = [], ign = { opcoes: 0, termo: 0, outros: 0 }; let bad = 0;
  for (const r of rows.slice(hi + 1)) {
    if (!r.some(x => String(x ?? '').trim())) continue;
    const mercado = c.mercado !== undefined ? plain(r[c.mercado]) : '', cod = String(r[c.ticker] ?? '').trim().toUpperCase();
    if (/opc|exerc/.test(mercado)) { ign.opcoes++; continue; }
    if (/termo/.test(mercado)) { ign.termo++; continue; }
    if (mercado && !/vista|fracion/.test(mercado)) { ign.outros++; continue; }
    const ticker = normTicker(cod);
    if (!ticker) { if (/^[A-Z]{5}\d{1,3}[A-Z]?$/.test(cod)) ign.opcoes++; else if (cod) bad++; continue; }
    const date = parseDate(r[c.date]), lado = plain(r[c.side]), side = /^(c|compra)/.test(lado) ? 'C' : /^(v|venda)/.test(lado) ? 'V' : '';
    const qc = parseMoney(r[c.qty]), qty = qc && qc > 0 && qc % 100 === 0 ? qc / 100 : 0, preco = c.price !== undefined ? parseMoney(r[c.price]) : null;
    let value = c.value !== undefined ? parseMoney(r[c.value]) : null; if (!(value > 0) && preco > 0) value = Math.round(preco * qty);
    if (!date || !side || !qty || !(value > 0)) { bad++; continue; }
    trades.push({ date, side, ticker, qty, value: Math.abs(value), fees: 0, inst: String(c.inst !== undefined ? r[c.inst] ?? '' : '').trim().slice(0, 80) });
  }
  return { trades: trades.sort(porData), ign, bad };
}
/** Arquivo (XLSX ou CSV) com a Negociação da B3. */
export async function lerArquivo(bytes) {
  if (!bytes?.length) throw new Error('O arquivo está vazio.');
  if (bytes.length > 10 * 1024 * 1024) throw new Error('O arquivo passa de 10 MB. Baixe um período menor.');
  const sig = String.fromCharCode(...bytes.subarray(0, 4));
  if (sig === '%PDF') throw new Error('PDF não é aceito. Na Área do Investidor da B3, baixe a Negociação em Excel.');
  if (sig === '\xd0\xcf\x11\xe0') throw new Error('Planilha no formato antigo do Excel (.xls). Abra e salve como .xlsx ou .csv.');
  if (sig.startsWith('PK')) {
    let erro; for (const sh of await readXlsx(bytes)) { try { return lerNegociacao(sh.rows); } catch (e) { erro = e; } }
    throw erro || new Error('A planilha está vazia.');
  }
  return lerNegociacao(parseCSV(decodeText(bytes)));
}
const chave = t => [t.date, t.side, t.ticker, t.qty, t.value, plain(t.inst)].join('|');
/** Marca como repetidas as operações que já existem (contando ocorrências: duas compras iguais no mesmo dia continuam duas). */
export function marcaRepetidas(existentes, novas) {
  const conta = new Map(); for (const t of existentes) conta.set(chave(t), (conta.get(chave(t)) || 0) + 1);
  return novas.map(t => { const k = chave(t), n = conta.get(k) || 0; if (n) conta.set(k, n - 1); return { ...t, dup: n > 0 }; });
}
