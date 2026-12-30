// Cotações: leitura das respostas da brapi, AwesomeAPI, PTAX do Banco Central e CoinGecko, conversor de moedas, ritmo da atualização ao vivo, horário do pregão, limite mensal e valor da posição. Puro (sem DOM), testável no Node.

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

/**
 * Valida a chave `cot` do cofre: { token, extras, fora, qtd, mes, req, ibov, moedas, criptos }. `moedas`: códigos acompanhados (ao menos um;
 * padrão dólar e euro). `criptos`: siglas das criptomoedas acompanhadas (padrão Bitcoin e Ethereum; pode ficar vazia).
 */
export function normaliza(o) {
  const c = obj(obj(o).cot), lista = (v, n) => [...new Set((Array.isArray(v) ? v : []).map(tickerOk).filter(t => t && t !== IBOV))].slice(0, n);
  const qtd = Object.fromEntries(Object.entries(obj(c.qtd)).map(([k, v]) => [tickerOk(k), num(v)]).filter(([k, v]) => k && k !== IBOV && v > 0 && v < 1e12).slice(0, 80).map(([k, v]) => [k, Math.round(v * 1e6) / 1e6]));
  return { cot: { token: tokenOk(c.token), extras: lista(c.extras, MAX_EXTRAS), fora: lista(c.fora, 80), qtd, mes: /^\d{4}-\d{2}$/.test(c.mes) ? c.mes : '', req: Number.isInteger(c.req) && c.req >= 0 && c.req <= 1e6 ? c.req : 0, ibov: c.ibov !== false, moedas: moedasOk(c.moedas), criptos: criptosOk(c.criptos) } };
}

/* ---------- Moedas ---------- */
/**
 * Moedas que a tela oferece: código → [nome, símbolo, país ou região]. A ordem é a da tela: as 12 mais negociadas do mundo na pesquisa
 * trienal do BIS de abril de 2025 (dólar, euro, iene, libra, yuan, franco suíço, dólar australiano, dólar canadense, dólar de Hong Kong,
 * dólar de Singapura, rupia indiana e won), e o peso argentino, vizinho e útil para quem viaja.
 */
export const MOEDAS = { USD: ['Dólar americano', 'US$', 'Estados Unidos'], EUR: ['Euro', '€', 'Zona do euro'], JPY: ['Iene japonês', '¥', 'Japão'], GBP: ['Libra esterlina', '£', 'Reino Unido'],
  CNY: ['Yuan chinês', 'CN¥', 'China'], CHF: ['Franco suíço', 'CHF', 'Suíça'], AUD: ['Dólar australiano', 'A$', 'Austrália'], CAD: ['Dólar canadense', 'C$', 'Canadá'],
  HKD: ['Dólar de Hong Kong', 'HK$', 'Hong Kong'], SGD: ['Dólar de Singapura', 'S$', 'Singapura'], INR: ['Rupia indiana', '₹', 'Índia'], KRW: ['Won sul-coreano', '₩', 'Coreia do Sul'], ARS: ['Peso argentino', 'ARS', 'Argentina'] };
export const MOEDAS_PADRAO = ['USD', 'EUR'];
/** Moedas com PTAX no Banco Central (a lista Moedas da API Olinda tem AUD, CAD, CHF, DKK, EUR, GBP, JPY, NOK, SEK e USD). */
export const PTAX_TEM = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'CHF', 'AUD'];
/** Lista de códigos válida, sem repetir, na ordem de MOEDAS; vazia ou inválida volta ao padrão. */
export function moedasOk(v) {
  const l = Array.isArray(v) ? new Set(v.map(x => String(x ?? '').toUpperCase())) : null;
  const ok = l ? Object.keys(MOEDAS).filter(k => l.has(k)) : [];
  return ok.length ? ok : [...MOEDAS_PADRAO];
}

/* ---------- Pares da AwesomeAPI: direto em reais ou calculado via dólar ---------- */
// O par em reais das nove primeiras moedas já está confirmado em uso. Para as outras, o app tenta o par em reais; se a AwesomeAPI
// não tiver, tenta o par com o dólar (XXX-USD, multiplica pelo dólar em reais; ou USD-XXX, divide) e marca "calculado via dólar".
export const PARES_CERTOS = ['USD', 'EUR', 'JPY', 'GBP', 'CNY', 'CHF', 'AUD', 'CAD', 'ARS'];
/** Pares possíveis de uma moeda, na ordem em que são tentados: [[par, tipo]], tipo 'brl' (direto), 'mult' (XXX-USD × USD-BRL) ou 'div' (USD-BRL ÷ USD-XXX). */
export const candidatos = k => !MOEDAS[k] ? [] : PARES_CERTOS.includes(k) ? [[k + '-BRL', 'brl']] : [[k + '-BRL', 'brl'], [k + '-USD', 'mult'], ['USD-' + k, 'div']];
/**
 * Rota de uma moeda conforme o que já se sabe nesta sessão (`rotas`: { HKD: { i, ok } }): { par, tipo, ok } ou null quando a fonte não tem
 * nenhum dos pares. ok: o par já respondeu (ou é dos confirmados).
 */
export function rotaDe(k, rotas = {}) {
  const c = candidatos(k), r = obj(rotas[k]), i = Number.isInteger(r.i) && r.i >= 0 ? r.i : 0;
  if (i >= c.length) return null;
  return { par: c[i][0], tipo: c[i][1], ok: PARES_CERTOS.includes(k) || r.ok === true };
}
/**
 * Pares para pedir numa rodada: { certos, testar }. certos: os que já responderam (e o dólar em reais quando alguma moeda é calculada via dólar);
 * testar: os ainda não confirmados (todos juntos; depois de um 404 misto, um por vez, para descobrir qual a fonte não tem). No máximo duas consultas.
 */
export function paresFx(cods, rotas = {}, umPorVez = false) {
  const certos = [], testar = []; let viaUsd = false;
  for (const k of moedasOk(cods)) { const r = rotaDe(k, rotas); if (!r) continue; if (r.tipo !== 'brl') viaUsd = true; (r.ok ? certos : testar).push(r.par); }
  if (viaUsd && !certos.includes('USD-BRL')) certos.unshift('USD-BRL');
  return { certos, testar: umPorVez ? testar.slice(0, 1) : testar };
}
const chave = par => par.replace('-', '');
const moedaDoPar = par => { const [a, b] = par.split('-'); return a === 'USD' && b !== 'BRL' ? b : a; };
const temBid = (j, par) => pos(obj(obj(j)[chave(par)]).bid) != null;
/**
 * Aprende com a resposta da consulta de teste (muda `rotas`). r: { ok, status, j }. Par que respondeu fica confirmado; par que faltou
 * passa para o próximo candidato. Um 404 com um par só condena esse par; com vários, devolve { umPorVez: true } para testar um de cada vez.
 * Falha de rede, 429 ou erro do servidor não ensinam nada.
 */
export function aprendeRotas(rotas, testados, r) {
  const passa = k => { const i = Number.isInteger(rotas[k]?.i) ? rotas[k].i : 0; rotas[k] = { i: i + 1, ok: false }; };
  if (!testados.length) return { umPorVez: false };
  if (r.ok) { for (const par of testados) { const k = moedaDoPar(par); if (temBid(r.j, par)) rotas[k] = { i: rotaIdx(k, par), ok: true }; else passa(k); } return { umPorVez: false }; }
  if (r.status === 404 || r.status === 400) { if (testados.length === 1) { passa(moedaDoPar(testados[0])); return { umPorVez: false }; } return { umPorVez: true }; }
  return { umPorVez: false };
}
const rotaIdx = (k, par) => Math.max(0, candidatos(k).findIndex(([p]) => p === par));
/** Endereço da AwesomeAPI para uma lista de pares (uma consulta só). */
export const urlPares = pares => 'https://economia.awesomeapi.com.br/json/last/' + pares.join(',');
/** Endereço com as moedas que já têm par em reais confirmado (compatível com a versão anterior). */
export const urlMoedas = cods => urlPares(moedasOk(cods).filter(k => PARES_CERTOS.includes(k)).map(k => k + '-BRL'));
const horaBR = s => { const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)/.exec(String(s ?? '')); if (!m) return null; const t = Date.parse(`${m[1]}T${m[2]}-03:00`); return Number.isFinite(t) ? t : null; };
const linhaAw = d => { const ts = num(d.timestamp); return { preco: pos(d.bid), venda: pos(d.ask), varR: num(d.varBid), varPct: num(d.pctChange), min: pos(d.low), max: pos(d.high), hora: ts ? hora(ts) : horaBR(d.create_date) }; };
/**
 * AwesomeAPI /json/last/...: { USD: { preco, venda, varR, varPct, min, max, hora, via }, ... }. Os números vêm como texto.
 * `j` pode juntar as duas consultas. Moeda calculada via dólar: preço = par com o dólar combinado com USD-BRL, variação composta,
 * sem mínima e máxima (não dá para combinar), hora = a mais antiga das duas, via: 'USD'.
 */
export function lerMoedas(j, cods = Object.keys(MOEDAS), rotas = {}) {
  const out = {}, usd = linhaAw(obj(obj(j).USDBRL));
  for (const cod of cods) {
    const r = rotaDe(cod, rotas); if (!r) continue;
    const d = linhaAw(obj(obj(j)[chave(r.par)])); if (d.preco == null) continue;
    if (r.tipo === 'brl') { out[cod] = d; continue; }
    if (usd.preco == null) continue;
    const mult = r.tipo === 'mult', preco = mult ? d.preco * usd.preco : usd.preco / d.preco;
    const pu = usd.varPct, pd = d.varPct, hs = [d.hora, usd.hora].filter(Boolean);
    const varPct = pd == null || pu == null ? null : (mult ? (1 + pd / 100) * (1 + pu / 100) - 1 : (1 + pu / 100) / (1 + pd / 100) - 1) * 100;
    out[cod] = { preco, venda: null, varR: varPct == null ? null : preco - preco / (1 + varPct / 100), varPct, min: null, max: null, hora: hs.length ? Math.min(...hs) : null, via: 'USD' };
  }
  return out;
}
const mdY = iso => `${iso.slice(5, 7)}-${iso.slice(8, 10)}-${iso.slice(0, 4)}`;
/** PTAX dos últimos 10 dias de uma moeda (API Olinda do Banco Central; datas no formato MM-DD-AAAA). */
export function urlPtax(cod, agora) {
  const fim = brasilia(agora).data, ini = brasilia(agora - 10 * 864e5).data;
  return 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)'
    + `?%40moeda='${encodeURIComponent(cod)}'&%40dataInicial='${mdY(ini)}'&%40dataFinalCotacao='${mdY(fim)}'&%24format=json&%24select=cotacaoCompra,cotacaoVenda,dataHoraCotacao,tipoBoletim`;
}
const fechamento = l => l.find(r => /^fechamento/i.test(r.tipo) && !/interbanc/i.test(r.tipo)) || null;
/**
 * Lê a resposta da PTAX: { data, compra, venda, hora, final, tipo, anterior: { data, venda } | null, varPct } ou null.
 * Vale o boletim de fechamento do dia mais recente; antes dele (das 10h às 13h), o último boletim parcial.
 */
export function lerPtax(j) {
  const l = (Array.isArray(j?.value) ? j.value : []).map(r => ({ compra: pos(r?.cotacaoCompra), venda: pos(r?.cotacaoVenda), hora: horaBR(r?.dataHoraCotacao), tipo: String(r?.tipoBoletim ?? '').slice(0, 40) }))
    .filter(r => r.venda && r.compra && r.hora).sort((a, b) => a.hora - b.hora);
  if (!l.length) return null;
  const dias = new Map(); for (const r of l) { const d = brasilia(r.hora).data; if (!dias.has(d)) dias.set(d, []); dias.get(d).push(r); }
  const ordem = [...dias.keys()].sort(), ult = ordem.at(-1), fim = fechamento(dias.get(ult)), r = fim || dias.get(ult).at(-1);
  const antes = ordem.slice(0, -1).reverse().map(d => [d, fechamento(dias.get(d))]).find(([, f]) => f);
  const anterior = antes ? { data: antes[0], venda: antes[1].venda } : null;
  return { data: ult, compra: r.compra, venda: r.venda, hora: r.hora, final: !!fim, tipo: r.tipo, anterior, varPct: anterior ? (r.venda / anterior.venda - 1) * 100 : null };
}
/** Converte com a taxa (reais por 1 unidade): para reais ou de reais. Arredonda em `casas` (centavos; 8 para quantidade de cripto). null se faltar algo. */
export function converte(valor, taxa, paraReais = true, casas = 2) {
  if (!(taxa > 0) || typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) return null;
  const f = 10 ** casas; return Math.round((paraReais ? valor * taxa : valor / taxa) * f) / f;
}
/**
 * Número digitado: "1.234,56", "1234,5", "0,005", "0.005" ou "100". Um ponto sozinho é separador de milhar só quando tem três dígitos
 * depois e não começa por zero ("1.000" = mil; "0.005" e "2.5" = decimais). Vazio: null; inválido ou negativo: NaN.
 */
export function numero(v) {
  const t = String(v ?? '').trim().replace(/\s|R\$/g, ''); if (!t) return null;
  let s;
  if (t.includes(',')) s = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1 || /^[1-9]\d{0,2}\.\d{3}$/.test(t)) s = t.replace(/\./g, '');
  else s = t;
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}
/** Casas decimais para mostrar uma cotação: 4 nas moedas fortes, 6 nas que valem centavos (iene, peso). */
export const casasFx = v => v >= 0.1 ? 4 : 6;

/* ---------- Atualização ao vivo das moedas ---------- */
// A AwesomeAPI guarda a resposta sem chave por 1 minuto: pedir antes disso devolve o mesmo número.
export const FX_VIVO_MS = 60000, FX_LENTO_MS = 5 * 60000, FX_FDS_MS = 30 * 60000, FX_TETO_DIA = 300, FX_RECUO_MAX = 30 * 60000;
export const PTAX_JANELA_MS = 15 * 60000, PTAX_FORA_MS = 3 * 3600e3;
/** Câmbio parado: sábado e domingo (o comercial não negocia; a cotação fica a de sexta). */
export const cambioParado = ms => { const s = brasilia(ms).sem; return s === 0 || s === 6; };
/** Intervalo da atualização automática: 1 min; 5 min depois de FX_TETO_DIA consultas no dia; 30 min no fim de semana. */
export const intervaloFx = (agora, nDia = 0) => cambioParado(agora) ? FX_FDS_MS : nDia >= FX_TETO_DIA ? FX_LENTO_MS : FX_VIVO_MS;
/**
 * Espera depois de uma falha (falhas = quantas seguidas, a partir de 1). 429 com Retry-After: o que a fonte pediu (de 1 min a 1 h);
 * 429 sem cabeçalho começa em 5 min; outras falhas em 1 min; dobra a cada falha, até 30 min.
 */
export function recuoFx(falhas, status, retryAfter) {
  const s = Number(retryAfter);
  if (status === 429 && Number.isFinite(s) && s > 0) return Math.min(Math.max(s * 1000, FX_VIVO_MS), 3600e3);
  const base = status === 429 ? FX_LENTO_MS : FX_VIVO_MS;
  return Math.min(base * 2 ** Math.max(0, Math.min(10, (falhas || 1) - 1)), FX_RECUO_MAX);
}
/** A PTAX sai em quatro janelas (10h, 11h, 12h e 13h, Circular BCB 3.506): de 10h a 13h40 dos dias úteis confere a cada 15 min; fora disso, a cada 3 h. */
export function intervaloPtax(agora) { const b = brasilia(agora); return b.sem >= 1 && b.sem <= 5 && b.min >= 600 && b.min <= 820 ? PTAX_JANELA_MS : PTAX_FORA_MS; }
/** Conta uma consulta automática no dia (muda `s`: { dia, n }). Devolve o total do dia. */
export function contaDia(s, agora) { const d = brasilia(agora).data; if (s.dia !== d) { s.dia = d; s.n = 0; } return ++s.n; }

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

/* ---------- Criptomoedas (CoinGecko) ---------- */
/**
 * As 12 maiores por valor de mercado na CoinGecko em 30/12/2026, sem contar tokens de ativos do mundo real (o Figure Heloc, 8º,
 * é um empréstimo imobiliário em forma de token, não uma moeda). sigla → [id na CoinGecko, nome, stablecoin?]. A ordem é a do valor de mercado.
 */
export const CRIPTOS = { BTC: ['bitcoin', 'Bitcoin'], ETH: ['ethereum', 'Ethereum'], USDT: ['tether', 'Tether', true], USDC: ['usd-coin', 'USD Coin', true],
  BNB: ['binancecoin', 'BNB'], XRP: ['ripple', 'XRP'], SOL: ['solana', 'Solana'], TRX: ['tron', 'TRON'], ZEC: ['zcash', 'Zcash'],
  HYPE: ['hyperliquid', 'Hyperliquid'], LEO: ['leo-token', 'LEO Token'], USDS: ['usds', 'USDS', true] };
export const CRIPTOS_PADRAO = ['BTC', 'ETH'];
/** Siglas válidas, sem repetir, na ordem de CRIPTOS. Sem lista (cópia antiga) ou só com siglas estranhas: o padrão. Lista vazia: nenhuma (a pessoa desmarcou todas). */
export function criptosOk(v) {
  if (!Array.isArray(v)) return [...CRIPTOS_PADRAO];
  const l = new Set(v.map(x => String(x ?? '').toUpperCase())), ok = Object.keys(CRIPTOS).filter(k => l.has(k));
  return ok.length || !v.length ? ok : [...CRIPTOS_PADRAO];
}
/** Uma consulta só para todas as escolhidas, em reais e em dólar, com a variação de 24 horas. '' se não houver nenhuma. */
export const urlCripto = cods => { const ids = criptosOk(cods).map(k => CRIPTOS[k][0]); return ids.length ? 'https://api.coingecko.com/api/v3/simple/price?ids=' + ids.join(',') + '&vs_currencies=brl,usd&include_24hr_change=true&include_last_updated_at=true' : ''; };
/** CoinGecko /simple/price: { BTC: { preco (R$), usd, varPct (24 h, em reais), varUsd, hora, stable }, ... }. */
export function lerCripto(j, cods = Object.keys(CRIPTOS)) {
  const out = {};
  for (const cod of cods) {
    if (!CRIPTOS[cod]) continue;
    const d = obj(obj(j)[CRIPTOS[cod][0]]), preco = pos(d.brl); if (preco == null) continue;
    out[cod] = { preco, usd: pos(d.usd), varPct: num(d.brl_24h_change), varUsd: num(d.usd_24h_change), hora: num(d.last_updated_at) ? hora(num(d.last_updated_at)) : null, stable: !!CRIPTOS[cod][2] };
  }
  return out;
}
// A API pública sem chave da CoinGecko divide um limite pequeno por endereço IP e é feita para testes: o app consulta pouco.
export const CRIPTO_MS = 10 * 60000, CRIPTO_NOVA_MS = 60000, CRIPTO_RECUO_MAX = 2 * 3600e3;
/** Espera depois de uma falha da CoinGecko: 429 começa em 20 min (ou o Retry-After, se maior); outras em 10 min; dobra até 2 h. */
export function recuoCripto(falhas, status, retryAfter) {
  const s = Number(retryAfter), base = status === 429 ? 20 * 60000 : CRIPTO_MS, f = Math.max(0, Math.min(10, (falhas || 1) - 1));
  const t = Math.min(base * 2 ** f, CRIPTO_RECUO_MAX);
  return status === 429 && Number.isFinite(s) && s > 0 ? Math.min(Math.max(s * 1000, t), CRIPTO_RECUO_MAX) : t;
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
