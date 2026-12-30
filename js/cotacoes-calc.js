// Cotações: leitura das respostas da brapi, AwesomeAPI e CoinGecko, horário do pregão, limite mensal e valor da posição. Puro (sem DOM), testável no Node.

export const LIVRES = ['PETR4', 'MGLU3', 'VALE3', 'ITUB4']; // a brapi responde estes sem token
export const IBOV = '^BVSP', MAX_EXTRAS = 30, INTERVALO_MS = 30 * 60000, INTERVALO_FX_MS = 10 * 60000, AVISO_REQ = 800, LIMITE_REQ = 1000;
export const CLASSES_COT = ['acoes', 'fii', 'etf', 'exterior']; // classes da carteira que têm cotação na bolsa
const BR_MS = -3 * 3600e3; // Brasília: UTC−3 o ano todo (sem horário de verão desde 2019)

const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const num = v => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null; };
const pos = v => { const n = num(v); return n != null && n > 0 ? n : null; };

/** Código de negociação: maiúsculas, sem espaços; o F do fracionário sai. Aceita o Ibovespa (^BVSP). Inválido: ''. */
export function tickerOk(v) {
  let t = String(v ?? '').toUpperCase().replace(/\s+/g, '');
  if (t === IBOV) return t;
  if (/^[A-Z0-9]{4}\d{1,2}F$/.test(t)) t = t.slice(0, -1);
  return /^[A-Z][A-Z0-9]{3}\d{1,2}$/.test(t) ? t : '';
}
/** Token da brapi: letras, números e poucos sinais. Inválido: ''. */
export const tokenOk = v => { const t = String(v ?? '').trim(); return /^[A-Za-z0-9_.-]{8,200}$/.test(t) ? t : ''; };

/** Valida a chave `cot` do cofre: { token, extras, fora, qtd, mes, req, ibov }. */
export function normaliza(o) {
  const c = obj(obj(o).cot), lista = (v, n) => [...new Set((Array.isArray(v) ? v : []).map(tickerOk).filter(t => t && t !== IBOV))].slice(0, n);
  const qtd = Object.fromEntries(Object.entries(obj(c.qtd)).map(([k, v]) => [tickerOk(k), num(v)]).filter(([k, v]) => k && k !== IBOV && v > 0 && v < 1e12).slice(0, 80).map(([k, v]) => [k, Math.round(v * 1e6) / 1e6]));
  return { cot: { token: tokenOk(c.token), extras: lista(c.extras, MAX_EXTRAS), fora: lista(c.fora, 80), qtd, mes: /^\d{4}-\d{2}$/.test(c.mes) ? c.mes : '', req: Number.isInteger(c.req) && c.req >= 0 && c.req <= 1e6 ? c.req : 0, ibov: c.ibov !== false } };
}

/* ---------- Lista acompanhada ---------- */
/** Ativos acompanhados: os da carteira com ticker (menos os tirados) e os adicionados. [{ ticker, nome, origem, qtdCarteira, ativos }] */
export function acompanhados(assets, cot) {
  const fora = new Set(cot.fora), m = new Map();
  for (const a of assets || []) {
    const t = tickerOk(a.ticker); if (!t || t === IBOV || !CLASSES_COT.includes(a.cls) || fora.has(t)) continue;
    const i = m.get(t) || { ticker: t, nome: String(a.name || t), origem: 'carteira', qtdCarteira: 0, ativos: [] };
    i.qtdCarteira += a.qty > 0 ? a.qty : 0; i.ativos.push(a.id); m.set(t, i);
  }
  for (const t of cot.extras) if (!m.has(t)) m.set(t, { ticker: t, nome: t, origem: 'extra', qtdCarteira: 0, ativos: [] });
  return [...m.values()];
}
/** Quantidade usada nas contas: a da carteira; sem ela, a digitada na tela. */
export const qtdDe = (item, cot) => item.qtdCarteira > 0 ? item.qtdCarteira : cot.qtd[item.ticker] || 0;
/** Sem token, só os quatro liberados respondem. */
export const liberado = (ticker, temToken) => temToken || LIVRES.includes(ticker);

/* ---------- Respostas ---------- */
const hora = v => { if (typeof v === 'number') return v > 1e12 ? v : v * 1000; const t = Date.parse(v); return Number.isFinite(t) ? t : null; };
/** Uma cotação da brapi, no formato antigo (/api/quote, campos soltos) ou no novo (/api/v2, dentro de `data`). */
function cotacao(r) {
  const d = r && r.data && typeof r.data === 'object' ? { ...r.data, symbol: r.symbol || r.data.symbol } : obj(r);
  const preco = pos(d.regularMarketPrice); if (preco == null) return null;
  const ant = pos(d.regularMarketPreviousClose), varR = num(d.regularMarketChange) ?? (ant ? preco - ant : null), varPct = num(d.regularMarketChangePercent) ?? (ant ? (preco / ant - 1) * 100 : null);
  return { ticker: tickerOk(d.symbol) || String(d.symbol || ''), nome: String(d.longName || d.shortName || '').slice(0, 120), preco, varR, varPct, min: pos(d.regularMarketDayLow), max: pos(d.regularMarketDayHigh), anterior: ant, hora: hora(d.regularMarketTime), moeda: typeof d.currency === 'string' ? d.currency : 'BRL' };
}
/** Barras diárias em ordem de data: [{ t (ms), preco, ajustado }]. */
function barras(l) {
  const vistos = new Set();
  return (Array.isArray(l) ? l : []).map(b => ({ t: hora(b?.date), preco: pos(b?.close), ajustado: pos(b?.adjustedClose) })).filter(b => b.t && b.preco && !vistos.has(b.t) && vistos.add(b.t)).sort((a, b) => a.t - b.t);
}
/** Lê a resposta da brapi: { cotacoes: [...], serie: [...] (do primeiro ativo, se veio) }. Lança se não veio cotação nenhuma. */
export function lerBrapi(j) {
  const res = Array.isArray(j?.results) ? j.results : [];
  const cotacoes = res.map(cotacao).filter(Boolean), r0 = res[0];
  const serie = barras(r0?.data?.historicalDataPrice ?? r0?.historicalDataPrice);
  if (!cotacoes.length && !serie.length) { const e = new Error('sem cotação'); e.tipo = 'naoexiste'; throw e; }
  return { cotacoes, serie };
}

/** Explica um erro da brapi em português: { tipo, msg, esperaMs }. status 0 = sem resposta (rede). */
export function erroBrapi(status, ticker, { token, retryAfter } = {}) {
  const tk = ticker === IBOV ? 'o Ibovespa' : ticker;
  if (status === 0) return { tipo: 'rede', msg: 'Não consegui falar com a brapi agora. Confira a internet; quando ela voltar, toque em Atualizar agora.' };
  if (status === 401) return token ? { tipo: 'token', msg: 'A brapi não aceitou o seu token. Confira se copiou o token inteiro, sem espaços, ou gere outro no painel da brapi e cole de novo.' }
    : { tipo: 'semtoken', msg: `Sem token, a brapi só mostra ${LIVRES.join(', ')}. Para ver ${tk}, crie a sua conta grátis e cole o token aqui.` };
  if (status === 429 || status === 402) { const s = Number(retryAfter); return { tipo: 'limite', esperaMs: Number.isFinite(s) && s > 0 ? Math.min(s, 86400) * 1000 : 3600e3, msg: 'A brapi avisou que o limite de consultas foi atingido (no plano grátis são 1.000 por mês, uma de cada vez). Parei as atualizações. Espere um pouco; se o limite do mês acabou, as cotações voltam no mês que vem, ou você pode acompanhar menos ativos.' }; }
  if (status === 403) return { tipo: 'plano', msg: `O plano grátis da brapi não inclui ${tk}. Os outros ativos continuam funcionando.` };
  if (status === 404 || status === 400) return { tipo: 'naoexiste', msg: `Não encontrei ${tk} na brapi. Confira se o código está certo, como PETR4 ou MXRF11.` };
  return { tipo: 'servidor', msg: 'A brapi está com problema agora. As últimas cotações continuam na tela; tente de novo mais tarde.' };
}

/** AwesomeAPI /json/last/USD-BRL,EUR-BRL: { USD: { preco, varR, varPct, min, max, hora }, EUR: ... }. Os números vêm como texto. */
export function lerMoedas(j) {
  const out = {};
  for (const [k, cod] of [['USDBRL', 'USD'], ['EURBRL', 'EUR']]) {
    const d = obj(obj(j)[k]), preco = pos(d.bid); if (preco == null) continue;
    const ts = num(d.timestamp);
    out[cod] = { preco, varR: num(d.varBid), varPct: num(d.pctChange), min: pos(d.low), max: pos(d.high), hora: ts ? hora(ts) : null };
  }
  return out;
}
/** CoinGecko /simple/price com brl: { BTC: { preco, varPct, hora }, ETH: ... }. */
export function lerCripto(j) {
  const out = {};
  for (const [k, cod] of [['bitcoin', 'BTC'], ['ethereum', 'ETH']]) {
    const d = obj(obj(j)[k]), preco = pos(d.brl); if (preco == null) continue;
    out[cod] = { preco, varPct: num(d.brl_24h_change), hora: num(d.last_updated_at) ? hora(num(d.last_updated_at)) : null };
  }
  return out;
}

/* ---------- Horário do pregão (Brasília) ---------- */
const z = n => String(n).padStart(2, '0');
const isoUTC = d => `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}`;
/** Data e hora de Brasília de um instante: { data: 'AAAA-MM-DD', hora: 'HH:MM', min (minutos desde 0h), sem (0 = domingo) }. */
export function brasilia(ms) {
  const d = new Date(ms + BR_MS);
  return { data: isoUTC(d), hora: `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`, min: d.getUTCHours() * 60 + d.getUTCMinutes(), sem: d.getUTCDay() };
}
function pascoa(Y) { // algoritmo de Meeus/Jones/Butcher
  const a = Y % 19, b = Math.floor(Y / 100), c = Y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return Date.UTC(Y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
const mais = (ms, dias) => isoUTC(new Date(ms + dias * 864e5));
/** Dias sem pregão na B3 num ano (feriados nacionais, Carnaval, Sexta-feira Santa, Corpus Christi, 24 e 31 de dezembro). */
export function feriadosB3(ano) {
  const p = pascoa(ano), fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-24', '12-25', '12-31'].map(d => `${ano}-${d}`);
  return new Set([...fixos, mais(p, -48), mais(p, -47), mais(p, -2), mais(p, 60)]);
}
/** Quarta-feira de Cinzas: o pregão só abre às 13h. */
const cinzas = ano => mais(pascoa(ano), -46);
/** Horário de verão dos EUA (do 2º domingo de março ao 1º domingo de novembro): a B3 fecha uma hora mais cedo. */
function verEUA(iso) {
  const a = +iso.slice(0, 4), dom = (m, n) => { const d1 = new Date(Date.UTC(a, m, 1)).getUTCDay(); return isoUTC(new Date(Date.UTC(a, m, 1 + ((7 - d1) % 7) + 7 * (n - 1)))); };
  return iso > dom(2, 2) && iso <= dom(10, 1); // a B3 muda na segunda-feira seguinte
}
/**
 * Situação do pregão de ações num instante: { aberto, diaUtil, abre, fecha ('HH:MM'), motivo, auto }.
 * Negociação regular das 10h às 17h55, leilão de fechamento até 18h (B3, desde 3/11/2026); com horário de verão nos EUA, até 17h.
 * `auto` diz se vale atualizar sozinho: pregão aberto ou até 30 min depois (as cotações chegam com atraso).
 */
export function pregao(ms) {
  const b = brasilia(ms), util = b.sem >= 1 && b.sem <= 5 && !feriadosB3(+b.data.slice(0, 4)).has(b.data);
  const abre = b.data === cinzas(+b.data.slice(0, 4)) ? 13 * 60 : 10 * 60, fecha = verEUA(b.data) ? 17 * 60 : 18 * 60, hm = m => `${z(Math.floor(m / 60))}:${z(m % 60)}`;
  const aberto = util && b.min >= abre && b.min < fecha;
  const motivo = aberto ? '' : !util ? (b.sem === 0 || b.sem === 6 ? 'fim de semana' : 'feriado na bolsa') : b.min < abre ? 'antes da abertura' : 'depois do fechamento';
  return { aberto, diaUtil: util, abre: hm(abre), fecha: hm(fecha), motivo, auto: util && b.min >= abre && b.min < fecha + 30 };
}

/* ---------- Intervalo e contador ---------- */
/** A cotação guardada em `at` (ms) já pode ser trocada? */
export const velho = (at, agora, intervalo = INTERVALO_MS) => !(at > 0) || agora - at >= intervalo;
/** Quando a próxima atualização fica liberada (ms). */
export const proxima = (at, intervalo = INTERVALO_MS) => (at || 0) + intervalo;
export const mesDe = ms => brasilia(ms).data.slice(0, 7);
/** Requisições estimadas no mês de `agora` (zera quando o mês vira). */
export const usoMes = (cot, agora) => cot.mes === mesDe(agora) ? cot.req : 0;
/** Soma `n` requisições ao contador do mês (muda `cot`). Devolve o total do mês. */
export function conta(cot, agora, n = 1) {
  const m = mesDe(agora); if (cot.mes !== m) { cot.mes = m; cot.req = 0; }
  cot.req = Math.min(1e6, cot.req + n); return cot.req;
}

/* ---------- Posição ---------- */
const c = v => Math.round(v * 100);
/** Valor da posição em centavos: { valor, varDia } (varDia null se a cotação não traz a variação). */
export function posicao(qtd, q) {
  if (!(qtd > 0) || !q || !(q.preco > 0)) return null;
  return { valor: c(qtd * q.preco), varDia: q.varR != null ? c(qtd * q.varR) : null };
}
/** Total da carteira acompanhada: { valor, varDia, pct, n } só com os ativos que têm quantidade e cotação em reais. */
export function total(linhas) {
  let valor = 0, varDia = 0, n = 0;
  for (const { qtd, q } of linhas) { const p = q && q.moeda === 'BRL' && posicao(qtd, q); if (!p || p.varDia == null) continue; valor += p.valor; varDia += p.varDia; n++; }
  const antes = valor - varDia;
  return n ? { valor, varDia, pct: antes > 0 ? varDia / antes * 100 : 0, n } : null;
}
/**
 * Trocas para "Atualizar valores da carteira": ativos com ticker, cotação em reais e quantidade
 * (a do próprio ativo; a digitada só vale se o ticker for de um único ativo). [{ id, nome, ticker, de, para, qtd, preco }]
 */
export function trocasCarteira(assets, cotacoes, qtdDigitada = {}) {
  const porTicker = new Map();
  for (const a of assets || []) { const t = tickerOk(a.ticker); if (t && CLASSES_COT.includes(a.cls)) porTicker.set(t, (porTicker.get(t) || 0) + 1); }
  const out = [];
  for (const a of assets || []) {
    const t = tickerOk(a.ticker), q = t && cotacoes.get(t); if (!q || q.moeda !== 'BRL' || !CLASSES_COT.includes(a.cls)) continue;
    const qtd = a.qty > 0 ? a.qty : porTicker.get(t) === 1 ? qtdDigitada[t] || 0 : 0, para = qtd > 0 ? c(qtd * q.preco) : 0;
    if (para > 0 && para !== a.value) out.push({ id: a.id, nome: a.name, ticker: t, de: a.value, para, qtd, preco: q.preco });
  }
  return out;
}

/* ---------- Flutuação ---------- */
/**
 * Resumo de uma série diária: { ini, fim, min, max, minT, maxT, varPct, volDia, volAno, n }.
 * Volatilidade = desvio padrão das variações diárias (pelo fechamento ajustado, quando vem), em %; a anual multiplica por √252.
 */
export function resumoSerie(serie) {
  const s = (serie || []).filter(b => b.preco > 0); if (s.length < 2) return null;
  let mn = s[0], mx = s[0]; for (const b of s) { if (b.preco < mn.preco) mn = b; if (b.preco > mx.preco) mx = b; }
  const r = []; for (let i = 1; i < s.length; i++) { const a = s[i - 1].ajustado || s[i - 1].preco, b = s[i].ajustado || s[i].preco; r.push((b / a - 1) * 100); }
  const media = r.reduce((x, y) => x + y, 0) / r.length, dp = r.length > 1 ? Math.sqrt(r.reduce((x, y) => x + (y - media) ** 2, 0) / (r.length - 1)) : 0;
  return { ini: s[0].preco, fim: s.at(-1).preco, iniT: s[0].t, fimT: s.at(-1).t, min: mn.preco, max: mx.preco, minT: mn.t, maxT: mx.t, varPct: (s.at(-1).preco / s[0].preco - 1) * 100, volDia: dp, volAno: dp * Math.sqrt(252), n: s.length };
}
/** Faixa só para leitura (não é recomendação): até 1,5% ao dia, balança pouco; até 3%, médio; acima, muito. */
export const nivelVol = volDia => volDia <= 1.5 ? 'pouco' : volDia <= 3 ? 'medio' : 'muito';
