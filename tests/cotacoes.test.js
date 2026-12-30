import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/cotacoes-calc.js';

const perto = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const brt = (iso, hm) => Date.parse(`${iso}T${hm}:00-03:00`); // instante a partir do horário de Brasília

// Respostas simuladas (formatos da documentação da brapi, AwesomeAPI e CoinGecko).
const BRAPI_V1 = { results: [{ symbol: 'PETR4', shortName: 'PETROBRAS PN', longName: 'Petróleo Brasileiro S.A. - Petrobras', currency: 'BRL', regularMarketPrice: 37.85, regularMarketChange: 0.52, regularMarketChangePercent: 1.393, regularMarketTime: '2026-12-30T17:30:00.000Z', regularMarketDayHigh: 38.1, regularMarketDayLow: 37.2, regularMarketPreviousClose: 37.33,
  historicalDataPrice: [{ date: 1767106800, open: 37, high: 38, low: 36.9, close: 37.5, volume: 1, adjustedClose: 37.5 }, { date: 1766934000, open: 36, high: 37, low: 35.8, close: 36, volume: 1, adjustedClose: 36 }, { date: 1767020400, open: 36, high: 37.4, low: 36, close: 37, volume: 1, adjustedClose: 37 }] }], requestedAt: '2026-12-30T17:45:00.000Z', took: 12 };
const BRAPI_V2 = { results: [{ requestedSymbol: 'VALE3', symbol: 'VALE3', changed: false, data: { shortName: 'VALE ON', currency: 'BRL', regularMarketPrice: 60, regularMarketChange: -1.2, regularMarketChangePercent: -1.96, regularMarketTime: '2026-06-14T17:08:02.000Z', regularMarketDayHigh: 61.5, regularMarketDayLow: 59.8 } }], requestedAt: '2026-06-14T17:30:00.000Z', took: 5 };
const MOEDAS = { USDBRL: { code: 'USD', codein: 'BRL', name: 'Dólar Americano/Real Brasileiro', high: '5.62', low: '5.55', varBid: '0.0312', pctChange: '0.56', bid: '5.6012', ask: '5.6020', timestamp: '1767115800', create_date: '2026-12-30 14:30:00' }, EURBRL: { code: 'EUR', bid: '6.10', pctChange: '-0.2', varBid: '-0.012', high: '6.15', low: '6.08', timestamp: '1767115800' } };
const CRIPTO = { bitcoin: { brl: 512345.67, brl_24h_change: -2.345, last_updated_at: 1767115790 }, ethereum: { brl: 19876.5, brl_24h_change: 1.1, last_updated_at: 1767115790 } };

test('códigos, token e normaliza', () => {
  assert.equal(C.tickerOk(' petr4 '), 'PETR4'); assert.equal(C.tickerOk('PETR4F'), 'PETR4'); assert.equal(C.tickerOk('MXRF11'), 'MXRF11'); assert.equal(C.tickerOk('^BVSP'), '^BVSP');
  assert.equal(C.tickerOk('PETR'), ''); assert.equal(C.tickerOk('<script>'), ''); assert.equal(C.tokenOk('  abcDEF123_xyz  '), 'abcDEF123_xyz'); assert.equal(C.tokenOk('com espaço no meio'), '');
  assert.deepEqual(C.normaliza({}), { cot: { token: '', extras: [], fora: [], qtd: {}, mes: '', req: 0, ibov: true, moedas: ['USD', 'EUR'] } });
  const n = C.normaliza({ cot: { token: 'tok-12345678', extras: ['vale3', 'VALE3', 'xx', '^BVSP', ...Array.from({ length: 40 }, (_, i) => 'ABCD' + (i + 1))], qtd: { PETR4: 10.5, BAD: 3, VALE3: -1 }, mes: '2026-12', req: 17, ibov: false } }).cot;
  assert.equal(n.token, 'tok-12345678'); assert.equal(n.extras[0], 'VALE3'); assert.equal(n.extras.length, C.MAX_EXTRAS); assert.ok(!n.extras.includes('^BVSP'));
  assert.deepEqual(n.qtd, { PETR4: 10.5 }); assert.equal(n.req, 17); assert.equal(n.ibov, false);
});

test('leitura da brapi: formato antigo (com histórico) e v2, e erros', () => {
  const a = C.lerBrapi(BRAPI_V1), q = a.cotacoes[0];
  assert.equal(q.ticker, 'PETR4'); assert.equal(q.preco, 37.85); assert.equal(q.varR, 0.52); perto(q.varPct, 1.393); assert.equal(q.min, 37.2); assert.equal(q.max, 38.1); assert.equal(q.hora, Date.parse('2026-12-30T17:30:00.000Z')); assert.equal(q.moeda, 'BRL');
  assert.deepEqual(a.serie.map(b => b.preco), [36, 37, 37.5], 'em ordem de data'); assert.equal(a.serie[0].t, 1766934000 * 1000);
  const b = C.lerBrapi(BRAPI_V2).cotacoes[0]; assert.equal(b.ticker, 'VALE3'); assert.equal(b.varR, -1.2); assert.equal(b.nome, 'VALE ON');
  const sem = C.lerBrapi({ results: [{ symbol: 'ABCD3', regularMarketPrice: 10, regularMarketPreviousClose: 8 }] }).cotacoes[0]; perto(sem.varR, 2); perto(sem.varPct, 25);
  assert.throws(() => C.lerBrapi({ results: [] }), e => e.tipo === 'naoexiste'); assert.throws(() => C.lerBrapi({ error: true, message: 'x' }));
  assert.equal(C.erroBrapi(0, 'PETR4').tipo, 'rede'); assert.equal(C.erroBrapi(401, 'PETR4', { token: 't' }).tipo, 'token'); assert.equal(C.erroBrapi(401, 'BBAS3', {}).tipo, 'semtoken');
  const l = C.erroBrapi(429, 'PETR4', { token: 't', retryAfter: '120' }); assert.equal(l.tipo, 'limite'); assert.equal(l.esperaMs, 120000); assert.match(l.msg, /1\.000 por mês/);
  assert.equal(C.erroBrapi(429, 'PETR4', {}).esperaMs, 3600e3); assert.equal(C.erroBrapi(404, 'XXXX3').tipo, 'naoexiste'); assert.equal(C.erroBrapi(403, '^BVSP').tipo, 'plano'); assert.match(C.erroBrapi(403, '^BVSP').msg, /Ibovespa/); assert.equal(C.erroBrapi(503, 'PETR4').tipo, 'servidor');
});

test('dólar, euro (texto) e cripto', () => {
  const m = C.lerMoedas(MOEDAS); perto(m.USD.preco, 5.6012); perto(m.USD.varPct, 0.56); perto(m.EUR.varR, -0.012); assert.equal(m.USD.hora, 1767115800000);
  assert.deepEqual(C.lerMoedas({ status: 404, code: 'CoinNotExists' }), {});
  const c = C.lerCripto(CRIPTO); assert.equal(c.BTC.preco, 512345.67); perto(c.BTC.varPct, -2.345); assert.equal(c.ETH.hora, 1767115790000); assert.deepEqual(C.lerCripto(null), {});
});

test('horário do pregão em Brasília, feriados e horário de verão dos EUA', () => {
  const p = C.pregao(brt('2026-12-30', '12:00')); assert.ok(p.aberto); assert.equal(p.fecha, '18:00');
  assert.ok(!C.pregao(brt('2026-12-30', '09:59')).aberto); assert.equal(C.pregao(brt('2026-12-30', '09:59')).motivo, 'antes da abertura');
  assert.ok(C.pregao(brt('2026-12-30', '17:59')).aberto); assert.ok(!C.pregao(brt('2026-12-30', '18:00')).aberto);
  assert.ok(C.pregao(brt('2026-12-30', '18:20')).auto, 'busca o fechamento que chega atrasado'); assert.ok(!C.pregao(brt('2026-12-30', '18:31')).auto);
  assert.equal(C.pregao(brt('2026-12-31', '12:00')).motivo, 'feriado na bolsa'); assert.equal(C.pregao(brt('2027-01-02', '12:00')).motivo, 'fim de semana');
  assert.ok(C.pregao(brt('2027-01-04', '10:00')).aberto);
  for (const d of ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04', '2026-11-20', '2027-03-26', '2027-05-27']) assert.ok(C.feriadosB3(+d.slice(0, 4)).has(d), d);
  const v = C.pregao(brt('2027-06-10', '16:30')); assert.ok(v.aberto); assert.equal(v.fecha, '17:00'); assert.ok(!C.pregao(brt('2027-06-10', '17:05')).aberto);
  assert.equal(C.pregao(brt('2027-03-12', '17:30')).fecha, '18:00', 'antes do horário de verão dos EUA'); assert.equal(C.pregao(brt('2027-03-15', '12:00')).fecha, '17:00');
  assert.equal(C.pregao(brt('2026-11-03', '12:00')).fecha, '18:00', 'B3 voltou para 18h em 3/11/2026');
  assert.ok(!C.pregao(brt('2027-02-10', '11:00')).aberto, 'Quarta-feira de Cinzas abre às 13h'); assert.ok(C.pregao(brt('2027-02-10', '13:30')).aberto);
  assert.deepEqual(C.brasilia(Date.parse('2026-12-31T02:30:00Z')), { data: '2026-12-30', hora: '23:30', min: 23 * 60 + 30, sem: 3 });
});

test('cache de 30 minutos e contador do mês', () => {
  const t = Date.parse('2026-12-30T15:00:00Z');
  assert.ok(C.velho(0, t)); assert.ok(!C.velho(t, t + 29 * 60000)); assert.ok(C.velho(t, t + 30 * 60000)); assert.equal(C.proxima(t), t + 30 * 60000);
  const cot = C.normaliza({}).cot; assert.equal(C.usoMes(cot, t), 0);
  assert.equal(C.conta(cot, t), 1); C.conta(cot, t, 4); assert.equal(C.usoMes(cot, t), 5); assert.equal(cot.mes, '2026-12');
  assert.equal(C.usoMes(cot, Date.parse('2027-01-01T03:00:00Z')), 0, 'virou o mês em Brasília'); assert.equal(C.usoMes(cot, Date.parse('2027-01-01T02:00:00Z')), 5, 'ainda é dezembro em Brasília');
  assert.equal(C.conta(cot, Date.parse('2027-01-02T12:00:00Z')), 1); assert.equal(cot.mes, '2027-01');
});

test('lista acompanhada, valor da posição e total', () => {
  const assets = [{ id: 'a', name: 'PETR4 - PETROBRAS', cls: 'acoes', ticker: 'PETR4', qty: 100, value: 300000 }, { id: 'b', name: 'PETR4 outra corretora', cls: 'acoes', ticker: 'PETR4', qty: 50, value: 150000 },
    { id: 'c', name: 'MXRF11', cls: 'fii', ticker: 'MXRF11', qty: 0, value: 100000 }, { id: 'd', name: 'Tesouro', cls: 'posfixado', ticker: '', qty: 0, value: 1 }, { id: 'e', name: 'ITUB4', cls: 'acoes', ticker: 'ITUB4', qty: 10, value: 1 }];
  const cot = { ...C.normaliza({}).cot, extras: ['VALE3', 'PETR4'], fora: ['ITUB4'], qtd: { MXRF11: 200, VALE3: 3 } };
  const l = C.acompanhados(assets, cot); assert.deepEqual(l.map(i => i.ticker), ['PETR4', 'MXRF11', 'VALE3']); assert.equal(l[0].qtdCarteira, 150); assert.deepEqual(l[0].ativos, ['a', 'b']);
  assert.equal(C.qtdDe(l[0], cot), 150); assert.equal(C.qtdDe(l[1], cot), 200, 'sem quantidade na carteira, vale a digitada'); assert.equal(C.qtdDe(l[2], cot), 3);
  assert.ok(C.liberado('PETR4', false)); assert.ok(!C.liberado('MXRF11', false)); assert.ok(C.liberado('MXRF11', true));
  const q = { preco: 37.85, varR: 0.52, moeda: 'BRL' }; assert.deepEqual(C.posicao(150, q), { valor: 567750, varDia: 7800 }); assert.equal(C.posicao(0, q), null);
  const tot = C.total([{ qtd: 150, q }, { qtd: 200, q: { preco: 10, varR: -0.1, moeda: 'BRL' } }, { qtd: 5, q: { preco: 100, varR: 1, moeda: 'USD' } }, { qtd: 0, q }]);
  assert.equal(tot.valor, 567750 + 200000); assert.equal(tot.varDia, 7800 - 2000); assert.equal(tot.n, 2); perto(tot.pct, 5800 / (767750 - 5800) * 100);
  const trocas = C.trocasCarteira(assets, new Map([['PETR4', q], ['MXRF11', { preco: 10, moeda: 'BRL' }], ['ITUB4', { preco: 30, moeda: 'BRL' }]]), cot.qtd);
  assert.deepEqual(trocas.map(t => [t.id, t.para]), [['a', 378500], ['b', 189250], ['c', 200000], ['e', 30000]]);
  assert.deepEqual(C.trocasCarteira([{ ...assets[2] }, { ...assets[2], id: 'c2' }], new Map([['MXRF11', { preco: 10, moeda: 'BRL' }]]), cot.qtd), [], 'quantidade digitada não vale para ticker repetido');
});

test('resumo da série: variação, mínima, máxima e volatilidade', () => {
  const s = [10, 11, 9.9, 10.89].map((p, i) => ({ t: i * 864e5, preco: p, ajustado: p }));
  const r = C.resumoSerie(s); perto(r.varPct, 8.9); assert.equal(r.min, 9.9); assert.equal(r.max, 11); assert.equal(r.maxT, 864e5); assert.equal(r.n, 4);
  const ret = [10, -10, 10], m = 10 / 3, dp = Math.sqrt(ret.reduce((a, x) => a + (x - m) ** 2, 0) / 2); perto(r.volDia, dp, 1e-9); perto(r.volAno, dp * Math.sqrt(252), 1e-9);
  assert.equal(C.nivelVol(1), 'pouco'); assert.equal(C.nivelVol(2), 'medio'); assert.equal(C.nivelVol(5), 'muito'); assert.equal(C.resumoSerie([{ t: 0, preco: 1 }]), null);
});

/* ---------- Rede simulada (fetch falso) ---------- */
function ambiente() {
  globalThis.document ??= { addEventListener() {}, visibilityState: 'visible', body: { contains: () => false } };
  globalThis.location ??= { hash: '#cotacoes' };
}
function fetchFalso(resp) {
  const pedidos = [];
  globalThis.fetch = async (url, o = {}) => {
    pedidos.push({ url, auth: o.headers?.authorization || '' });
    const r = resp(url, o) ?? { status: 404, body: { error: true } };
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.body, headers: { get: k => (r.headers || {})[k.toLowerCase()] ?? null } };
  };
  return pedidos;
}
const appFalso = (token = 'meu-token-123', assets = [{ id: 'a', name: 'PETR4', cls: 'acoes', ticker: 'PETR4', qty: 100, value: 1 }, { id: 'b', name: 'MXRF11', cls: 'fii', ticker: 'MXRF11', qty: 0, value: 1 }]) => {
  const app = { state: { assets, cot: { ...C.normaliza({}).cot, token } }, salvos: 0, params: {} };
  app.session = { active: '', save() { app.salvos++; } };
  return app;
};
const ok = body => ({ status: 200, body });
const padrao = url => url.includes('awesomeapi') ? ok(MOEDAS) : url.includes('coingecko') ? ok(CRIPTO) : url.includes('brapi.dev') ? ok({ results: [{ ...BRAPI_V1.results[0], symbol: decodeURIComponent(url.split('/quote/')[1].split('?')[0]) }] }) : null;

test('rede simulada: token no cabeçalho, cache de 30 min, contador e Ibovespa', async t => {
  ambiente(); const M = await import('../js/cotacoes.js'), agora0 = Date.now(); let desloca = 0;
  t.mock.method(Date, 'now', () => agora0 + desloca);
  const pedidos = fetchFalso(padrao), app = appFalso();
  assert.equal(await M.atualizar(app), 3, 'Ibovespa, PETR4 e MXRF11');
  const brapi = pedidos.filter(p => p.url.includes('brapi.dev'));
  assert.deepEqual(brapi.map(p => p.url), ['https://brapi.dev/api/quote/%5EBVSP', 'https://brapi.dev/api/quote/PETR4', 'https://brapi.dev/api/quote/MXRF11']);
  assert.ok(brapi.every(p => p.auth === 'Bearer meu-token-123' && !p.url.includes('token=')), 'token só no cabeçalho');
  assert.equal(app.state.cot.req, 3); assert.equal(app.salvos, 1, 'grava o contador sem redesenhar'); assert.equal(M.emMemoria().get('PETR4').preco, 37.85);
  assert.equal(await M.atualizar(app), 0, 'dentro dos 30 minutos não busca de novo'); assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 3);
  desloca = 31 * 60000; assert.equal(await M.atualizar(app), 3, 'depois de 30 minutos busca de novo'); assert.equal(app.state.cot.req, 6);
  // Gráfico: 1 consulta com range=3mo.
  await M.buscarSerie(app, 'PETR4'); assert.ok(pedidos.at(-1).url.endsWith('/quote/PETR4?range=3mo&interval=1d')); assert.equal(M.serieEmMemoria('PETR4').length, 3); assert.equal(app.state.cot.req, 7);
  assert.equal(pedidos.filter(p => p.url.includes('awesomeapi')).length, 0, 'as ações não buscam moedas: o relógio das moedas é outro');
});

test('rede simulada: sem token só os liberados; limite e token recusado param tudo', async t => {
  ambiente(); const M = await import('../js/cotacoes.js'); let desloca = 0; const agora0 = Date.now();
  t.mock.method(Date, 'now', () => agora0 + desloca);
  let pedidos = fetchFalso(padrao), app = appFalso('');
  assert.equal(await M.atualizar(app), 1, 'só PETR4; sem Ibovespa e sem MXRF11'); assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 1); assert.equal(pedidos.find(p => p.url.includes('brapi')).auth, '');
  assert.equal(app.state.cot.req, 0, 'sem token não conta no limite da conta');
  // Limite estourado no primeiro: os outros nem são pedidos.
  pedidos = fetchFalso(url => url.includes('brapi') ? { status: 429, body: { error: true, message: 'limite' }, headers: { 'retry-after': '600' } } : padrao(url));
  app = appFalso();
  await M.atualizar(app); assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 1); assert.equal(M.erroEmMemoria('^BVSP').tipo, 'limite');
  desloca = 40 * 60000; pedidos.length = 0; await M.atualizar(app); assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 1, 'depois da espera tenta de novo');
  // Token recusado: para até trocar o token.
  pedidos = fetchFalso(url => url.includes('brapi') ? { status: 401, body: { error: true, code: 'INVALID_TOKEN' } } : padrao(url)); app = appFalso('token-errado-1');
  await M.atualizar(app); assert.equal(M.erroEmMemoria('^BVSP').tipo, 'token'); desloca += 31 * 60000; pedidos.length = 0; await M.atualizar(app); assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 0);
  // Ativo que não existe.
  pedidos = fetchFalso(url => url.includes('XXXX3') ? { status: 404, body: { error: true } } : padrao(url)); app = appFalso('outro-token-1', [{ id: 'z', name: 'XXXX3', cls: 'acoes', ticker: 'XXXX3', qty: 1, value: 1 }]); app.state.cot.ibov = false;
  await M.atualizar(app); assert.equal(M.erroEmMemoria('XXXX3').tipo, 'naoexiste');
  // Sem internet: a mensagem é de rede (e o fallback com token no endereço é tentado uma vez).
  pedidos = fetchFalso(() => { throw new TypeError('Failed to fetch'); }); app = appFalso('mais-um-token', [{ id: 'y', name: 'VALE3', cls: 'acoes', ticker: 'VALE3', qty: 1, value: 1 }]); app.state.cot.ibov = false;
  await M.atualizar(app); assert.equal(M.erroEmMemoria('VALE3').tipo, 'rede'); assert.equal(app.state.cot.req, 0);
});

/* ---------- Moedas, PTAX e conversor ---------- */
const TODAS = { USDBRL: MOEDAS.USDBRL, EURBRL: MOEDAS.EURBRL, GBPBRL: { bid: '7.1234', ask: '7.13', varBid: '0.02', pctChange: '0.28', high: '7.2', low: '7.05', timestamp: '1767115800' },
  ARSBRL: { bid: '0.0041', ask: '0.0042', varBid: '-0.0001', pctChange: '-2.38', high: '0.0043', low: '0.0040', timestamp: '1767115800' }, JPYBRL: { bid: '0.03521', ask: '0.03525', varBid: '0', pctChange: '0', high: '0.0353', low: '0.0351', timestamp: '1767115800' },
  CADBRL: { bid: '4.01', pctChange: '0.1', varBid: '0.004' }, CHFBRL: { bid: '6.4', pctChange: '0.2', varBid: '0.01', create_date: '2026-12-30 14:30:00' }, CNYBRL: { bid: '0.77', pctChange: '0', varBid: '0' }, AUDBRL: { bid: '3.55', pctChange: '-0.1', varBid: '-0.003' } };
// Formato da API Olinda (PTAX/CotacaoMoedaPeriodo): dois dias completos e um dia só com boletins parciais.
const PTAX = { value: [
  { cotacaoCompra: 5.51, cotacaoVenda: 5.5106, dataHoraCotacao: '2026-12-28 10:04:28.123', tipoBoletim: 'Abertura' },
  { cotacaoCompra: 5.52, cotacaoVenda: 5.5206, dataHoraCotacao: '2026-12-28 13:06:28.457', tipoBoletim: 'Fechamento' },
  { cotacaoCompra: 5.58, cotacaoVenda: 5.5806, dataHoraCotacao: '2026-12-29 13:04:29.947', tipoBoletim: 'Fechamento' },
  { cotacaoCompra: 5.57, cotacaoVenda: 5.5706, dataHoraCotacao: '2026-12-29 10:02:27.1', tipoBoletim: 'Abertura' },
  { cotacaoCompra: 5.6, cotacaoVenda: 5.6006, dataHoraCotacao: '2026-12-30 11:03:30.5', tipoBoletim: 'Intermediário' },
  { cotacaoCompra: 5.59, cotacaoVenda: 5.5906, dataHoraCotacao: '2026-12-30 10:03:30.5', tipoBoletim: 'Abertura' },
  { cotacaoCompra: 'x', cotacaoVenda: null, dataHoraCotacao: 'ontem', tipoBoletim: 'Fechamento' }] };

test('moedas: escolha guardada em cot.moedas, leitura das nove moedas e endereço único', () => {
  assert.deepEqual(C.normaliza({ cot: { moedas: ['gbp', 'USD', 'USD', 'XYZ', 7, null] } }).cot.moedas, ['USD', 'GBP'], 'na ordem da tela, sem repetir, sem código estranho');
  assert.deepEqual(C.normaliza({ cot: { moedas: [] } }).cot.moedas, ['USD', 'EUR'], 'vazia volta ao padrão'); assert.deepEqual(C.normaliza({ cot: { moedas: 'USD' } }).cot.moedas, ['USD', 'EUR']);
  const velho = { token: 'tok-12345678', extras: ['VALE3'], fora: [], qtd: {}, mes: '2026-12', req: 3, ibov: false }; assert.deepEqual(C.normaliza({ cot: velho }).cot, { ...velho, moedas: ['USD', 'EUR'] }, 'cópia antiga continua igual');
  assert.equal(C.urlMoedas(['EUR', 'USD', 'JPY']), 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,JPY-BRL');
  const m = C.lerMoedas(TODAS); assert.deepEqual(Object.keys(m), Object.keys(C.MOEDAS)); perto(m.GBP.preco, 7.1234); perto(m.GBP.venda, 7.13); perto(m.ARS.varPct, -2.38); perto(m.JPY.preco, 0.03521);
  assert.equal(m.CHF.hora, Date.parse('2026-12-30T14:30:00-03:00'), 'sem timestamp, usa create_date (Brasília)'); assert.equal(m.CAD.min, null);
  assert.deepEqual(Object.keys(C.lerMoedas(TODAS, ['USD'])), ['USD']); assert.deepEqual(C.lerMoedas({ status: 404, code: 'CoinNotExists' }), {}); assert.deepEqual(C.lerMoedas(null), {});
  assert.equal(C.casasFx(5.6), 4); assert.equal(C.casasFx(0.035), 6);
  assert.ok(!C.PTAX_TEM.includes('ARS') && !C.PTAX_TEM.includes('CNY') && C.PTAX_TEM.every(k => C.MOEDAS[k]));
});

test('PTAX: endereço da Olinda, fechamento do último dia, parcial antes das 13h e variação', () => {
  const u = C.urlPtax('USD', brt('2026-12-30', '12:00'));
  assert.ok(u.startsWith('https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?'));
  assert.ok(u.includes("%40moeda='USD'") && u.includes("%40dataInicial='12-20-2026'") && u.includes("%40dataFinalCotacao='12-30-2026'") && u.includes('%24format=json'), u);
  const p = C.lerPtax(PTAX); assert.equal(p.data, '2026-12-30'); assert.equal(p.final, false, 'só boletins parciais hoje'); perto(p.venda, 5.6006, 1e-9); assert.equal(p.tipo, 'Intermediário');
  assert.deepEqual(p.anterior, { data: '2026-12-29', venda: 5.5806 }); perto(p.varPct, (5.6006 / 5.5806 - 1) * 100);
  const f = C.lerPtax({ value: PTAX.value.filter(r => !r.dataHoraCotacao.startsWith('2026-12-30')) }); assert.equal(f.data, '2026-12-29'); assert.ok(f.final); perto(f.compra, 5.58); assert.equal(f.anterior.data, '2026-12-28');
  assert.equal(f.hora, Date.parse('2026-12-29T13:04:29.947-03:00'));
  assert.equal(C.lerPtax({ value: [] }), null); assert.equal(C.lerPtax(null), null); assert.equal(C.lerPtax({ value: [PTAX.value[0]] }).anterior, null);
});

test('conversor: para reais e de reais, em centavos, sem taxa nada', () => {
  assert.equal(C.converte(100, 5.6012), 560.12); assert.equal(C.converte(560.12, 5.6012, false), 100); assert.equal(C.converte(1000, 0.03521), 35.21);
  assert.equal(C.converte(0, 5), 0); assert.equal(C.converte(10, 0), null); assert.equal(C.converte(-1, 5), null); assert.equal(C.converte(NaN, 5), null); assert.equal(C.converte('10', 5), null);
});

test('ritmo das moedas: 1 minuto, mais lento depois do teto do dia e no fim de semana; recuo e PTAX', () => {
  const qua = brt('2026-12-30', '15:00');
  assert.equal(C.intervaloFx(qua, 0), 60000); assert.equal(C.intervaloFx(qua, C.FX_TETO_DIA), 5 * 60000); assert.equal(C.intervaloFx(brt('2027-01-02', '15:00')), 30 * 60000, 'sábado'); assert.equal(C.intervaloFx(brt('2027-01-03', '23:00')), 30 * 60000, 'domingo');
  assert.ok(C.cambioParado(brt('2027-01-02', '12:00'))); assert.ok(!C.cambioParado(brt('2027-01-04', '00:30')));
  assert.equal(C.recuoFx(1, 429, '120'), 120000, 'Retry-After da fonte'); assert.equal(C.recuoFx(1, 429, '5'), 60000, 'no mínimo 1 minuto'); assert.equal(C.recuoFx(1, 429, '99999'), 3600e3, 'no máximo 1 hora');
  assert.equal(C.recuoFx(1, 429), 5 * 60000); assert.equal(C.recuoFx(2, 429), 10 * 60000); assert.equal(C.recuoFx(9, 429), 30 * 60000, 'teto de 30 min');
  assert.equal(C.recuoFx(1, 0), 60000); assert.equal(C.recuoFx(3, 500), 4 * 60000);
  assert.equal(C.intervaloPtax(brt('2026-12-30', '10:30')), 15 * 60000); assert.equal(C.intervaloPtax(brt('2026-12-30', '13:45')), 3 * 3600e3); assert.equal(C.intervaloPtax(brt('2027-01-02', '11:00')), 3 * 3600e3);
  const d = {}; assert.equal(C.contaDia(d, qua), 1); C.contaDia(d, qua); assert.equal(d.n, 2); assert.equal(C.contaDia(d, brt('2026-12-31', '09:00')), 1, 'virou o dia');
  // Uso normal: tela aberta 15 minutos por dia = 15 consultas à AwesomeAPI; mesmo 8 horas seguidas ficam em 300 + 36 (depois do teto, a cada 5 min).
  const dia8h = n => { let k = 0, t = 0; while (t < 8 * 3600e3) { t += C.intervaloFx(qua, k); k++; } return k; }; assert.ok(dia8h() <= C.FX_TETO_DIA + 40, String(dia8h()));
});

test('rede simulada das moedas: uma consulta para todas, PTAX ao lado, 1 minuto de cache, recuo em 429 e PTAX como reserva', async t => {
  ambiente(); const M = await import('../js/cotacoes.js'), agora0 = brt('2026-12-30', '11:30'); let desloca = 0;
  t.mock.method(Date, 'now', () => agora0 + desloca);
  const olinda = url => url.includes('olinda.bcb.gov.br') ? ok(PTAX) : null;
  let pedidos = fetchFalso(url => olinda(url) || (url.includes('awesomeapi') ? ok(TODAS) : padrao(url)));
  const app = appFalso(''); app.state.cot.moedas = ['USD', 'EUR', 'ARS'];
  assert.equal(await M.atualizarMoedas(app, { auto: true, cripto: true }), true); assert.equal(pedidos.filter(p => p.url.includes('coingecko')).length, 1, 'cripto só quando a tela Cotações pede');
  const aw = () => pedidos.filter(p => p.url.includes('awesomeapi')), ol = () => pedidos.filter(p => p.url.includes('olinda'));
  assert.deepEqual(aw().map(p => p.url), ['https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,ARS-BRL'], 'sem token, uma consulta para as três');
  assert.equal(ol().length, 2, 'PTAX do dólar e do euro; o peso argentino não tem'); assert.ok(ol().some(p => p.url.includes("'EUR'")));
  assert.equal(pedidos.filter(p => p.url.includes('brapi')).length, 0, 'moedas não gastam consultas da brapi');
  const fx = M.fxEmMemoria(); perto(fx.USD.preco, 5.6012); perto(fx.ARS.preco, 0.0041); assert.ok(!fx.USD.ptax); perto(M.ptaxEmMemoria('USD').venda, 5.6006);
  assert.equal(M.estadoMoedas().n, 1, 'conta no dia');
  desloca = 30000; await M.atualizarMoedas(app, { auto: true }); assert.equal(aw().length, 1, 'dentro do minuto de cache não pede de novo');
  await M.atualizarMoedas(app, { forcar: true }); assert.equal(aw().length, 1, 'nem pelo botão');
  desloca = 61000; await M.atualizarMoedas(app, { auto: true }); assert.equal(aw().length, 2, 'depois de 1 minuto pede'); assert.equal(ol().length, 2, 'PTAX só a cada 15 minutos na janela');
  desloca = 16 * 60000; await M.atualizarMoedas(app, { auto: true }); assert.equal(ol().length, 4, 'PTAX renovada');
  // 429 com Retry-After: espera o que a fonte pediu, inclusive no botão.
  pedidos = fetchFalso(url => olinda(url) || (url.includes('awesomeapi') ? { status: 429, body: { status: 429, message: 'limite' }, headers: { 'retry-after': '180' } } : padrao(url)));
  desloca = 18 * 60000; await M.atualizarMoedas(app, { auto: true }); assert.equal(aw().length, 1); const e = M.estadoMoedas(); assert.equal(e.erro, 'limite'); assert.equal(e.prox, agora0 + desloca + 180000);
  desloca += 61000; await M.atualizarMoedas(app, { auto: true }); await M.atualizarMoedas(app, { forcar: true }); assert.equal(aw().length, 1, 'respeita o recuo');
  perto(M.fxEmMemoria().USD.preco, 5.6012, 1e-9); // continua mostrando a última que veio
  desloca += 120000; await M.atualizarMoedas(app, { auto: true }); assert.equal(aw().length, 2, 'depois do recuo tenta de novo'); assert.equal(M.estadoMoedas().falhas, 2);
  // AwesomeAPI fora do ar num login novo: vale a PTAX.
  pedidos = fetchFalso(url => olinda(url) || (url.includes('awesomeapi') ? { status: 503, body: null } : padrao(url)));
  const novo = appFalso(''); await M.atualizarMoedas(novo, { auto: true }); const r = M.fxEmMemoria();
  assert.ok(r.USD.ptax && r.EUR.ptax); perto(r.USD.preco, 5.6006); assert.equal(r.ARS, undefined, 'sem PTAX do peso'); assert.equal(M.estadoMoedas().erro, 'servidor'); assert.equal(M.estadoMoedas().prox, agora0 + desloca + 60000);
});
