import { readXlsx } from './xlsx.js';
import { lerPDF, ErroPDF } from './pdf.js';
export const MAX_BYTES = 10 * 1024 * 1024, MAX_ROWS = 20000;
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  // Os bancos costumam declarar a codificação errada; o conteúdo decide.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** Valor em centavos inteiros, ou null. `dot`: ponto é sempre decimal (OFX). */
export function parseMoney(v, dot = false) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v ?? '').replace(/R\$|\s|\u00a0/gi, '').replace(/[−–]/g, '-');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/[DC]$/i.test(s)) { neg ||= /D$/i.test(s); s = s.slice(0, -1); }
  if (/^[+-]|-$/.test(s)) { neg ||= s.includes('-'); s = s.replace(/^[+-]|-$/g, ''); }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  let d = Math.max(c, p);
  if (c < 0 && p >= 0 && !dot && (s.indexOf('.') !== p || s.length - p === 4)) d = -1; // 1.234 e 1.234.567 são milhares
  if (p < 0 && c >= 0 && s.indexOf(',') !== c) d = -1;
  const n = Number(d < 0 ? s.replace(/[.,]/g, '') : s.slice(0, d).replace(/[.,]/g, '') + '.' + s.slice(d + 1));
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) || 0 : null;
}

export function parseDate(v) {
  let y, m, d, r;
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  if ((r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [, y, m, d] = r;
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(s))) { [, d, m, y] = r; if (y.length === 2) y = '20' + y; }
  else if ((r = /^(\d{4})(\d{2})(\d{2})/.exec(s))) [, y, m, d] = r;
  else return '';
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, t = new Date(iso + 'T00:00:00Z');
  return !isNaN(t) && t.toISOString().slice(0, 10) === iso && +y > 1990 ? iso : '';
}

/** Hora 'HH:MM' de uma célula (texto com hora, data com hora, fração de dia do Excel) ou ''. Meia-noite em ponto conta como "sem hora" (é o que os bancos põem quando não sabem). */
export function parseTime(v) {
  let h, m, r;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) { const t = Math.round((v - Math.floor(v)) * 1440) % 1440; h = Math.floor(t / 60); m = t % 60; }
  else if ((r = /(?:^|[\sT])(\d{1,2})[:h](\d{2})(?::\d{2}(?:\.\d+)?)?(?=$|[\s+\-zZ.])/.exec(String(v ?? '').trim()))) { h = +r[1]; m = +r[2]; }
  else return '';
  return h <= 23 && m <= 59 && (h || m) ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : '';
}
/** Hora do OFX (DTPOSTED = AAAAMMDDHHMMSS[fuso]). */
const ofxTime = v => { const r = /^\d{8}(\d{2})(\d{2})/.exec(v); return r && +r[1] <= 23 && +r[2] <= 59 && (+r[1] || +r[2]) ? `${r[1]}:${r[2]}` : ''; };
/** Quando todas as linhas têm a mesma hora, ela é de enfeite (muitos bancos põem 10:00 ou 12:00 em tudo): fica só a data. */
const semHoraFalsa = tx => { const hs = new Set(tx.map(t => t.time)); if (tx.length > 1 && hs.size === 1) for (const t of tx) delete t.time; else for (const t of tx) if (!t.time) delete t.time; return tx; };

const unesc = s => s.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,6});/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[e] ?? String.fromCodePoint(Math.min(+e.slice(1), 0x10ffff)));
const tag = (s, name) => { const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(s); return m ? unesc(m[1]).trim() : ''; };
const isBalanceLine = d => /^saldo\b/.test(plain(d));

/** Um arquivo OFX pode trazer várias contas: devolve uma entrada por conta. */
export function parseOFX(text) {
  text = text.replace(/\0/g, '');
  const org = tag(text, 'ORG');
  const starts = [...text.matchAll(/<(CC)?STMTRS>/gi)];
  if (!starts.length) throw new Error('Este OFX não contém extrato de conta nem de cartão.');
  return starts.map((m, i) => {
    const part = text.slice(m.index, starts[i + 1]?.index), card = !!m[1], acct = tag(part, 'ACCTID');
    let bad = 0; const tx = [];
    for (const raw of part.split(/<STMTTRN>/i).slice(1)) {
      const chunk = raw.split(/<\/(?:STMTTRN|BANKTRANLIST)>|<LEDGERBAL>/i)[0];
      const name = tag(chunk, 'NAME'), memo = tag(chunk, 'MEMO');
      const desc = !name || memo.includes(name) ? memo : !memo || name.includes(memo) ? name : `${name} ${memo}`;
      if (isBalanceLine(desc)) continue;
      const dt = tag(chunk, 'DTPOSTED'), date = parseDate(dt), amount = parseMoney(tag(chunk, 'TRNAMT'), true);
      if (!date || amount === null) { bad++; continue; }
      if (amount) tx.push({ date, time: ofxTime(dt), amount, desc: desc || 'Sem descrição', fitid: tag(chunk, 'FITID') });
    }
    semHoraFalsa(tx);
    const led = /<LEDGERBAL>([\s\S]{0,400})/i.exec(part)?.[1] ?? '';
    const balance = card ? null : parseMoney(tag(led, 'BALAMT'), true);
    return { kind: 'extrato', format: 'OFX', ext: `ofx:${tag(part, 'BANKID')}:${acct}`, account: `${card ? 'Cartão' : 'Conta'} ${org || tag(part, 'BANKID') || 'bancária'}${acct ? ' ' + acct.slice(-4) : ''}`.slice(0, 60), type: card ? 'cartao' : 'conta', tx, bad, balance, balanceDate: balance === null ? '' : parseDate(tag(led, 'DTASOF')) };
  });
}

export function parseCSV(text) {
  text = text.replace(/^\ufeff/, '');
  const head = text.split(/\r?\n/, 25).join('\n').replace(/"[^"]*"/g, '');
  const sep = [';', '\t', ','].map(c => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; if (rows.length > MAX_ROWS) throw new Error(`O arquivo passa de ${MAX_ROWS.toLocaleString('pt-BR')} linhas. Exporte um período menor.`); }
    else if (c !== '\r') cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

const COLS = {
  date: /^(data|date|dia|data ?[/e-]? ?hora|data (do |da )?(lancamento|lanc\.?|movimento|movimentacao|mov\.?|operacao|transacao|compra|contabil|efetiva)|data mov\.?|dt\.?.*)$/,
  desc: /^(descricao|descricao do lancamento|historico|historico do lancamento|title|lancamento|estabelecimento|detalhes?|memo|description|titulo|complemento|favorecido|nome)$/,
  amount: /^(valor|amount|valor \(r\$\)|valor \(em r\$\)|valor r\$|valor em r\$|valor do lancamento|valor lancamento|valor da transacao|value|quantia|montante)$/,
  credit: /^(credito|creditos|entradas?|credito \(r\$\)|credito r\$|credito \(\+\)|valor credito|receitas?)$/, debit: /^(debito|debitos|saidas?|debito \(r\$\)|debito r\$|debito \(-\)|valor debito|despesas?)$/,
  balance: /^(saldo|balance|saldo \(r\$\)|saldo r\$|saldo do dia|saldo apos lancamento)$/, id: /^(identificador|id|id da transacao|documento|n(o|º|°)? ?(do )?documento|doc\.?)$/,
  hora: /^(hora|horario|hora (da |do )?(transacao|lancamento|compra|operacao|movimento)|time)$/,
  sinal: /^(d\/c|c\/d|deb\/cred|cred\/deb|dc|natureza|sinal|tipo de lancamento|tipo de transacao|debito\/credito)$/,
};
export function guessColumns(rows) {
  for (let r = 0; r < Math.min(30, rows.length); r++) {
    const h = rows[r].map(plain), m = { header: r, desc: [] };
    h.forEach((c, i) => { for (const k in COLS) if (COLS[k].test(c)) { if (k === 'desc') m.desc.push(i); else if (m[k] === undefined) m[k] = i; break; } });
    if (m.date !== undefined && (m.amount !== undefined || m.credit !== undefined || m.debit !== undefined)) {
      const nuCard = h.join() === 'date,title,amount', nuConta = h.join() === 'data,valor,identificador,descricao', inter = h.includes('data lancamento') && h.includes('historico'), interCard = h.includes('lancamento') && h.includes('categoria') && h.includes('tipo');
      return { ...m, invert: nuCard || interCard, type: nuCard || interCard ? 'cartao' : 'conta', account: nuCard ? 'Cartão Nubank' : nuConta ? 'Conta Nubank' : interCard ? 'Cartão Inter' : inter ? 'Conta Inter' : '' };
    }
  }
  return null;
}
export function csvToStatement(rows, m) {
  const tx = [], bal = []; let bad = 0;
  for (const r of rows.slice(m.header + 1)) {
    const date = parseDate(r[m.date]), desc = [...new Set(m.desc.map(i => r[i]).filter(Boolean))].join(' ');
    if (isBalanceLine(desc)) continue;
    let amount = m.amount !== undefined ? parseMoney(r[m.amount]) : null;
    if (m.amount === undefined) { const c = parseMoney(r[m.credit]), d = parseMoney(r[m.debit]); if (c !== null || d !== null) amount = Math.abs(c ?? 0) - Math.abs(d ?? 0); }
    if (!date || amount === null) { bad++; continue; }
    if (m.sinal !== undefined && amount > 0 && /^(d\b|deb|saida|-)/.test(plain(r[m.sinal]))) amount = -amount;
    if (m.invert) amount = -amount;
    if (!amount) continue;
    tx.push({ date, time: parseTime(m.hora !== undefined ? r[m.hora] : r[m.date]), amount, desc: (desc || 'Sem descrição').slice(0, 300), fitid: m.id !== undefined ? r[m.id] || '' : '' });
    bal.push(m.balance !== undefined ? parseMoney(r[m.balance]) : null);
  }
  semHoraFalsa(tx);
  let runningOk = null, balance = null, balanceDate = '';
  if (tx.length && bal.every(b => b !== null)) {
    const asc = tx.every((t, i) => !i || bal[i] === bal[i - 1] + t.amount), desc = tx.every((t, i) => i === tx.length - 1 || bal[i] === bal[i + 1] + t.amount);
    runningOk = asc || desc;
    const last = asc ? tx.length - 1 : desc ? 0 : -1;
    if (last >= 0) { balance = bal[last]; balanceDate = tx[last].date; }
  }
  return { kind: 'extrato', format: 'CSV', ext: '', account: m.account || '', type: m.type || 'conta', tx, bad, balance, balanceDate, runningOk };
}

const indexer = s => { s = plain(s); return /ipca|igp/.test(s) ? 'ipca' : /pre/.test(s) ? 'prefixado' : /\bdi\b|cdi|selic|pos/.test(s) ? 'posfixado' : ''; };
export const classFromName = s => { const p = plain(s); return Object.entries({ posfixado: /pos.?fix|selic|cdi/, prefixado: /pre.?fix/, ipca: /ipca|renda\+|educa\+/, fii: /imobili|\bfiis?\b/, acoes: /^aco(es|ao)/, etf: /\betfs?\b/, exterior: /exterior|bdr|internacional/, cripto: /cripto|bitcoin/, fundos: /fundo/ }).find(([, r]) => r.test(p))?.[0] || 'outros'; };

export function parseB3(sheets) {
  const out = new Map(); let known = 0, noValue = 0;
  for (const { name, rows } of sheets) {
    const sh = plain(name);
    const cls = /^acoes/.test(sh) ? 'acoes' : /^bdr/.test(sh) ? 'exterior' : /^etf/.test(sh) ? 'etf' : /^fundo/.test(sh) ? 'fii' : /renda fixa/.test(sh) ? 'rf' : /tesouro/.test(sh) ? 'td' : null;
    if (!cls) continue;
    const hi = rows.findIndex((r, i) => i < 30 && r.some(c => plain(c) === 'produto')); if (hi < 0) continue;
    known++;
    const h = rows[hi].map(plain), col = n => h.findIndex(c => c === n), val = [/valor atualizado.*curva/, /valor atualizado.*fechamento/, /valor atualizado.*mtm/, /^valor atualizado$/].map(r => h.findIndex(c => r.test(c))).filter(i => i >= 0);
    const c = { p: col('produto'), inst: col('instituicao'), em: col('emissor'), ix: col('indexador'), iss: col('data de emissao'), mat: col('vencimento'), code: h.findIndex(x => x === 'codigo de negociacao' || x === 'codigo' || x === 'codigo isin'), q: col('quantidade') };
    for (const r of rows.slice(hi + 1)) {
      const name = String(r[c.p] ?? '').trim(); if (!name || plain(name) === 'total') continue;
      const value = val.map(i => parseMoney(r[i])).find(v => v > 0);
      if (!value) { noValue++; continue; }
      const k = cls === 'rf' ? indexer(r[c.ix]) || 'outros' : cls === 'td' ? classFromName(name) : cls;
      const inst = String(r[c.inst] ?? '').trim(), key = [r[c.code] || name, inst].join('|'), prev = out.get(key);
      const tk = String(r[c.code] ?? '').trim().toUpperCase().replace(/F$/, ''), ticker = /^[A-Z]{4}\d{1,2}$/.test(tk) ? tk : '', qn = c.q >= 0 ? parseMoney(r[c.q]) : null, qty = qn > 0 ? qn / 100 : 0;
      if (prev) { prev.value += value; prev.qty += qty; continue; }
      out.set(key, { name, ticker, qty, cls: k, inst, issuer: cls === 'td' ? 'Tesouro Nacional' : String(r[c.em] ?? '').trim(), value, issue: parseDate(r[c.iss]), maturity: parseDate(r[c.mat]), liquid: /tesouro selic/i.test(name), source: 'b3' });
    }
  }
  if (!known) throw new Error('Não encontrei as abas do relatório de Posição da B3 nesta planilha.');
  return { kind: 'carteira', format: 'Posição B3', assets: [...out.values()], noValue };
}

export function parsePortfolioCsv(rows) {
  const h = rows[0].map(plain), col = n => h.findIndex(c => c.startsWith(n));
  const c = { cls: col('classe'), name: col('nome'), inst: col('instituicao'), em: col('emissor'), v: col('valor'), iss: col('emissao'), mat: col('vencimento'), liq: col('liquidez') };
  const assets = [], g = (r, i) => i < 0 ? '' : r[i] ?? ''; let noValue = 0;
  for (const r of rows.slice(1)) {
    const value = parseMoney(g(r, c.v)), name = g(r, c.name); if (!name || !(value > 0)) { noValue++; continue; }
    assets.push({ name, cls: classFromName(g(r, c.cls)), inst: g(r, c.inst), issuer: g(r, c.em), value, issue: parseDate(g(r, c.iss)), maturity: parseDate(g(r, c.mat)), liquid: /^(s|sim|diaria|imediata)/.test(plain(g(r, c.liq))), source: 'manual' });
  }
  return { kind: 'carteira', format: 'Planilha modelo', assets, noValue };
}

/** Linhas de uma tabela HTML (vários bancos salvam o extrato como .xls que, por dentro, é uma página). */
export function htmlRows(text) {
  const rows = [];
  for (const tr of text.split(/<tr[\s>]/i).slice(1)) {
    const cells = [...tr.split(/<\/tr>/i)[0].matchAll(/<t[dh][^>]*>([\s\S]*?)(?=<t[dh][\s>]|<\/t[dh]>|$)/gi)].map(m => unesc(m[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim());
    if (cells.some(Boolean)) rows.push(cells); if (rows.length > MAX_ROWS) throw new Error(`O arquivo passa de ${MAX_ROWS.toLocaleString('pt-BR')} linhas. Exporte um período menor.`);
  }
  return rows;
}
/** Extrato em linhas (CSV, planilha ou tabela): reconhece as colunas sozinho ou pede para indicar. */
function linhasDeExtrato(rows, formato) {
  if (rows.length < 2 || rows.every(r => r.length < 2)) return null;
  const h = rows[0].map(plain);
  if (h.some(c => c.startsWith('classe')) && h.some(c => c.startsWith('valor'))) return parsePortfolioCsv(rows);
  const m = guessColumns(rows);
  if (m && m.desc.length) { const r = csvToStatement(rows, m); r.format = formato; return r; }
  return { kind: 'mapear', rows, guess: m };
}

/** Identifica o arquivo pelo conteúdo. Devolve uma lista de resultados a revisar. */
/** `opcoes.senha`: senha do PDF protegido (usada só nesta leitura, nunca guardada). */
export async function readFile(name, bytes, opcoes = {}) {
  if (!bytes.length) throw new Error('O arquivo está vazio.');
  if (bytes.length > MAX_BYTES) throw new Error('O arquivo passa de 10 MB. Exporte um período menor.');
  const sig = String.fromCharCode(...bytes.subarray(0, 4));
  if (sig === '%PDF' || /%PDF-/.test(String.fromCharCode(...bytes.subarray(0, 1024)))) return [await lerPDFExtrato(bytes, opcoes.senha)];
  if (sig.startsWith('PK')) {
    const sheets = await readXlsx(bytes);
    try { return [parseB3(sheets)]; } catch { /* não é a Posição da B3: tenta como extrato */ }
    const texto = sheets.map(sh => ({ ...sh, rows: sh.rows.map(r => r.map(c => typeof c === 'number' ? c : String(c ?? '').trim())) })).filter(sh => sh.rows.length > 1);
    for (const sh of texto) { const m = guessColumns(sh.rows); if (m && m.desc.length) { const r = csvToStatement(sh.rows, m); r.format = 'Planilha'; return [r]; } }
    if (texto.length) return [{ kind: 'mapear', rows: texto[0].rows, guess: guessColumns(texto[0].rows) }];
    throw new Error('A planilha está vazia ou não tem um extrato que eu reconheça.');
  }
  if (sig === '\xd0\xcf\x11\xe0') throw new Error('Planilha no formato antigo do Excel (.xls). Abra no Google Planilhas ou no Excel e salve como .xlsx ou .csv.');
  const text = decodeText(bytes);
  if (/<OFX>/i.test(text)) return parseOFX(text);
  if (/<table[\s>]/i.test(text)) { const r = linhasDeExtrato(htmlRows(text), 'Planilha'); if (r) return [r]; }
  const r = linhasDeExtrato(parseCSV(text), 'CSV');
  if (!r) throw new Error('Não reconheci o arquivo. Use OFX, CSV, Excel (XLSX) ou a planilha Posição da B3.');
  return [r];
}

/* ---------- Fatura ou extrato em PDF (o texto vem de js/pdf.js) ---------- */
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const LONGOS = new Set(['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']);
const mesDe = t => { const x = plain(t).replace(/\.$/, ''); return (x.length === 3 || LONGOS.has(x)) && MESES[x.slice(0, 3)] || 0; };
const VALOR = /^[-+]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}[-+DC]?$/;
const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''; };
const ano = y => y.length === 2 ? 2000 + +y : +y;
/** Data no começo de tk[i]: 05/12, 05/12/2025, 05/DEZ, "05 DEZ", "05 de dez. 2025". Devolve { d, m, y, n } (n = palavras usadas). */
export function dataPDF(tk, i) {
  let r = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?$/.exec(tk[i] || '');
  if (r && +r[2] >= 1 && +r[2] <= 12 && +r[1] >= 1 && +r[1] <= 31) return { d: +r[1], m: +r[2], y: r[3] ? ano(r[3]) : 0, n: 1 };
  if ((r = /^(\d{1,2})[/-]([A-Za-zç]{3,9})\.?$/.exec(tk[i] || '')) && mesDe(r[2])) return { d: +r[1], m: mesDe(r[2]), y: 0, n: 1 };
  if (/^\d{1,2}$/.test(tk[i] || '') && +tk[i] >= 1 && +tk[i] <= 31) {
    let j = i + 1; if (plain(tk[j]) === 'de') j++;
    const m = mesDe(tk[j] || ''); if (!m) return null;
    let k = j + 1; if (plain(tk[k]) === 'de' && /^\d{4}$/.test(tk[k + 1] || '')) k++;
    return /^\d{4}$/.test(tk[k] || '') ? { d: +tk[i], m, y: +tk[k], n: k - i + 1 } : { d: +tk[i], m, y: 0, n: j - i + 1 };
  }
  return null;
}
/** Junta sinais e símbolos ao número: "- R$ 1.234,56" vira "-1.234,56"; "50,00 D" vira "50,00D". */
const normalizaLinha = t => String(t).replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u00a0/g, ' ')
  .replace(/(^|\s)([-+])\s*R\$\s*/gi, '$1$2').replace(/(^|[^A-Za-z])R\$\s*/gi, '$1 ')
  .replace(/(^|\s)([-+])\s+(?=\d[\d.]*,\d{2}(?:\s|$|[-+DC]))/g, '$1$2').replace(/(\d,\d{2})\s+([-+DC])(?=\s|$)/g, '$1$2').replace(/\s+/g, ' ').trim();
const IGNORA = [
  ['saldo', /^saldo\b|\bsaldo (anterior|do dia|final|disponivel|em conta)\b|^s ?a ?l ?d ?o\b/],
  ['total', /^(total|subtotal|sub-total|valor total|total geral)\b/],
  ['resumo', /^(resumo|limite|valor (minimo|da fatura)|pagamento minimo|minimo|fatura anterior|lancamentos( no cartao| nacionais| internacionais| do mes| atuais)?$|encargos( financeiros| totais| do mes| cobrados)?$|juros (do rotativo|rotativo|de financiamento)|taxa de juros|cet\b|custo efetivo|credito rotativo|parcelamento de fatura|proxima fatura|demais faturas|compras parceladas)/],
];
// Juros e encargos COM data são cobrança de verdade (o banco lança no dia): entram como lançamento. Sem data, são o quadro-resumo da fatura.
const ENCARGO_COM_DATA = /^(juros|encargos?|credito rotativo|parcelamento de fatura|multa|mora\b|iof)/;
const PAGAMENTO = /^(pagamento|pagto|pgto|pag\.? ?fat|pagamento de fatura|credito de pagamento)\b/;
const ESTORNO = /\bestorno|\bestornad|\bdevolu|\breembols|\bcashback|\bcredito (de|por|ref)|\bajuste a credito/;
const CREDITO_CONTA = /credito|recebid|deposito|salario|rendimento|estorno|devolu|resgate|reembols/;
const BANCOS = [['Nubank', /nubank|nu pagamentos/], ['Itaú', /\bitau\b|itaucard/], ['Bradesco', /bradesco/], ['Santander', /santander/], ['Caixa', /caixa economica|\bcaixa\b/], ['Banco do Brasil', /banco do brasil|ourocard/], ['Inter', /banco inter\b|\binter\b/], ['C6', /\bc6\b/], ['Sicredi', /sicredi/], ['Sicoob', /sicoob/], ['BTG', /\bbtg\b/], ['XP', /\bxp (investimentos|visa|cartao)/]];

/** Data de referência (vencimento, fechamento, fim do período ou a maior data com ano) para completar o ano das datas DD/MM. */
function referencia(txts, hoje) {
  const data = s => { let r = /(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b/.exec(s); if (r) return iso(ano(r[3]), +r[2], +r[1]); if ((r = /(\d{1,2}) (?:de )?([a-z]{3,9})\.?,? (?:de )?(\d{4})/.exec(s)) && mesDe(r[2])) return iso(+r[3], mesDe(r[2]), +r[1]); return ''; };
  for (const re of [/vencimento|vence em|venc\b|venc\./, /fechamento|data de corte|corte\b/]) for (const t of txts) { const i = t.search(re); if (i >= 0) { const d = data(t.slice(i, i + 60)); if (d) return d; } }
  for (const t of txts) { const r = /(\d{1,2}\/\d{1,2}\/\d{4}) ?(?:a|ate|-) ?(\d{1,2}\/\d{1,2}\/\d{4})/.exec(t); if (r) return data(r[2]); }
  let max = ''; for (const t of txts) for (const m of t.matchAll(/\d{1,2}\/\d{1,2}\/\d{4}/g)) { const d = data(m[0]); if (d > max) max = d; }
  return max || hoje;
}

/**
 * Lançamentos de uma fatura de cartão ou extrato a partir das linhas de texto do PDF (strings ou { texto }).
 * Devolve o mesmo formato da importação de CSV/OFX, mais `pdf` (achados, ignorados, total da fatura).
 */
export function parsePDFTexto(linhas, hoje = new Date().toISOString().slice(0, 10)) {
  const cru = linhas.map(l => String(typeof l === 'string' ? l : l?.texto ?? '')).filter(l => l.trim()), txt = cru.map(normalizaLinha), baixo = txt.map(plain), tudo = baixo.join('\n');
  const cartao = /\bfatura\b/.test(tudo) && /venciment|pagamento minimo|limite/.test(tudo) || /pagamento minimo/.test(tudo);
  const ref = referencia(baixo, hoje), refT = Date.parse(ref + 'T00:00:00Z');
  const brutos = [], ignorados = []; let dolarAntes = false, ultimaData = null, anterior = false, totalDoc = null;
  const motivo = d => { for (const [m, re] of IGNORA) if (re.test(d)) return m; return cartao && PAGAMENTO.test(d) ? 'pagamento' : ''; };
  const completa = ({ d, m, y }) => { if (y) return iso(y, m, d); const ry = +ref.slice(0, 4); let r = iso(ry, m, d); if (r && Date.parse(r + 'T00:00:00Z') > refT + 20 * 864e5) r = iso(ry - 1, m, d); return r; };
  txt.forEach((linha, li) => {
    const tk = linha.split(' '), lb = baixo[li], lc = plain(cru[li]);
    // Cabeçalho com dólar e real: diz em que ordem vêm as colunas de valor.
    if (/us\$|\busd\b|dolar/.test(lc) && /(^|[^u])r\$|\breais\b/.test(lc) && !dataPDF(tk, 0)) dolarAntes = lc.search(/us\$|\busd\b|dolar/) < lc.search(/(^|[^u])r\$|\breais\b/);
    const achou = [];
    for (let i = 0; i < tk.length;) {
      const dt = dataPDF(tk, i); if (!dt) { if (achou.length || i === 0) break; i++; continue; }
      let j = i + dt.n; const ini = j; while (j < tk.length && !VALOR.test(tk[j])) j++;
      if (j >= tk.length || j === ini) break;
      const vals = []; while (j < tk.length && VALOR.test(tk[j])) { if (!/^(us\$|usd)$/i.test(tk[j - 1] || '')) vals.push(tk[j]); j++; }
      const desc = tk.slice(ini, j - vals.length).filter(w => !/^(us\$|usd)$/i.test(w)).join(' ').replace(/^[•*·.]{2,}\s*\d{4}\s+/, '').trim();
      achou.push({ dt, desc, v: vals.length > 1 && dolarAntes ? vals[vals.length - 1] : vals[0] }); i = j;
    }
    // Extrato que só põe a data na primeira linha do dia
    if (!achou.length && !cartao && anterior && ultimaData && /[a-z]/i.test(tk[0] || '') && !dataPDF(tk, 0)) {
      const j = tk.findIndex(w => VALOR.test(w)); if (j > 0) achou.push({ dt: ultimaData, desc: tk.slice(0, j).join(' '), v: tk[j] });
    }
    anterior = achou.length > 0;
    if (!achou.length) {
      const m = tk.some(w => VALOR.test(w)) && motivo(plain(tk.filter(w => !VALOR.test(w)).join(' ')));
      if (m) { ignorados.push({ texto: linha.slice(0, 120), motivo: m }); if (m === 'total' && totalDoc === null && /fatura|lancamentos|a pagar/.test(lb)) totalDoc = parseMoney(tk.filter(w => VALOR.test(w)).pop()); }
      return;
    }
    for (const a of achou) {
      ultimaData = a.dt; const d = plain(a.desc), m0 = motivo(d), m = m0 === 'resumo' && ENCARGO_COM_DATA.test(d) ? '' : m0;
      if (m) { ignorados.push({ texto: `${a.desc} ${a.v}`.slice(0, 120), motivo: m }); continue; }
      const date = completa(a.dt), v = parseMoney(a.v.replace(/\+$/, '')), cred = /^\+|[C+]$/.test(a.v);
      if (!date || v === null || !a.desc) continue;
      brutos.push({ date, desc: a.desc.slice(0, 300), v, cred, d });
    }
  });
  // Sinal: numa fatura, o lado que aparece mais é o dos gastos; crédito marcado e estorno entram como entrada.
  const neg = brutos.filter(b => b.v < 0).length, pos = brutos.length - neg, semSinal = !brutos.some(b => b.v < 0 || b.cred);
  const tx = [];
  for (const b of brutos) {
    let amount = cartao ? (neg > pos ? b.v : -b.v) : semSinal ? (CREDITO_CONTA.test(b.d) ? Math.abs(b.v) : -Math.abs(b.v)) : b.v;
    if (cartao && b.cred) amount = Math.abs(b.v);
    if (cartao && amount < 0 && ESTORNO.test(b.d)) amount = -amount;
    if (amount) tx.push({ date: b.date, amount, desc: b.desc, fitid: '' });
  }
  const cab = baixo.slice(0, 40).filter(l => !dataPDF(l.split(' '), 0)).join('\n'), banco = BANCOS.find(([, re]) => re.test(cab))?.[0], fim = /final:? ?(\d{4})\b/.exec(cab)?.[1];
  const account = banco ? `${cartao ? 'Cartão' : 'Conta'} ${banco}${fim ? ' final ' + fim : ''}` : cartao ? `Cartão de crédito${fim ? ' final ' + fim : ''}` : '';
  const soma = -tx.reduce((a, t) => a + t.amount, 0);
  return { kind: 'extrato', format: 'PDF', ext: '', account, type: cartao ? 'cartao' : 'conta', tx, bad: 0, balance: null, balanceDate: '', runningOk: null,
    pdf: { linhas: txt.length, lancamentos: tx.length, ignorados, referencia: ref, total: cartao ? totalDoc : null, soma: cartao ? soma : null, semSinal: !cartao && semSinal && tx.length > 0 } };
}

/** PDF de fatura ou extrato: lê o texto (com a senha, se houver) e acha os lançamentos. A senha não é guardada. */
export async function lerPDFExtrato(bytes, senha) {
  const doc = await lerPDF(bytes, senha || '');
  const r = parsePDFTexto(doc.linhas);
  if (!r.tx.length) throw new ErroPDF(`Li o PDF (${doc.paginas === 1 ? '1 página' : doc.paginas + ' páginas'}), mas não encontrei lançamentos com data, descrição e valor. Alguns bancos montam o PDF de um jeito que não dá para ler. Exporte em OFX ou CSV, que funcionam melhor.`, 'sem-lancamentos');
  r.pdf.paginas = doc.paginas; r.pdf.cifrado = doc.cifrado;
  return r;
}
