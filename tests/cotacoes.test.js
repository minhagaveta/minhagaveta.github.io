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
  assert.deepEqual(C.normaliza({}), { cot: { token: '', extras: [], fora: [], qtd: {}, mes: '', req: 0, ibov: true } });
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
  // Bloco da Visão geral em outro login (outra sessão): nada na memória dele, nenhuma consulta.
  const antes = pedidos.length; assert.equal(M.blocoVisao(appFalso()), null); assert.equal(pedidos.length, antes);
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
