// Fumaça da tela Cotações com a brapi, a AwesomeAPI, a PTAX (Banco Central) e a CoinGecko simuladas (page.route): sem token, moedas ao vivo
// com relógio simulado (pausa oculto, recuo em 429, PTAX como reserva), as 12 moedas mais negociadas (pares descobertos sozinhos, via dólar),
// as 12 criptomoedas (escolher, guardar, atualizar a cada 10 min, recuo em 429), conversor, token, lista, gráfico, carteira, Visão geral, erros
// e capturas no claro e no escuro.
// Uso: CHROME=/tmp/chromium node tests/fumaca-cotacoes.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', xlsx: 'application/octet-stream', ofx: 'text/plain', csv: 'text/csv' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, accept' };
const LIVRES = ['PETR4', 'MGLU3', 'VALE3', 'ITUB4'], PRECO = { PETR4: 37.85, VALE3: 60, '^BVSP': 128450, EXEM3: 20, FIIX11: 10 };
let modo = 'normal';
// Série de 60 pregões que sobe e desce (para o gráfico).
const serie = base => Array.from({ length: 60 }, (_, i) => { const c = +(base * (1 + 0.04 * Math.sin(i / 5) + i * 0.001)).toFixed(2); return { date: Math.floor(Date.now() / 1000) - (60 - i) * 86400, open: c, high: c, low: c, close: c, volume: 1000, adjustedClose: c }; });
function brapi(route, pedidos) {
  const req = route.request(), u = new URL(req.url()), tk = decodeURIComponent(u.pathname.split('/quote/')[1]), auth = req.headers().authorization || '';
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET' } });
  pedidos.push({ tk, auth, range: u.searchParams.get('range'), url: req.url() });
  if (modo === 'limite') return route.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '600' }, contentType: 'application/json', body: JSON.stringify({ error: true, message: 'Limite de requisições atingido' }) });
  if (!auth && !LIVRES.includes(tk)) return route.fulfill({ status: 401, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: true, message: 'Token de autenticação não fornecido', code: 'MISSING_TOKEN' }) });
  if (tk === 'ZZZZ3') return route.fulfill({ status: 404, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: true, message: 'Não encontramos a ação ZZZZ3', code: 'NOT_FOUND' }) });
  const p = PRECO[tk] || 15, r = { symbol: tk, shortName: tk + ' SA', longName: tk === '^BVSP' ? 'IBOVESPA' : `Empresa ${tk} S.A.`, currency: 'BRL', regularMarketPrice: p, regularMarketChange: tk === 'VALE3' ? -1.2 : +(p * 0.014).toFixed(2), regularMarketChangePercent: tk === 'VALE3' ? -1.96 : 1.4,
    regularMarketTime: new Date(Date.now() - 20 * 60000).toISOString(), regularMarketDayHigh: +(p * 1.02).toFixed(2), regularMarketDayLow: +(p * 0.98).toFixed(2), regularMarketPreviousClose: +(p / 1.014).toFixed(2), ...(u.searchParams.get('range') === '3mo' && { historicalDataPrice: serie(p) }) };
  route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ results: [r], requestedAt: new Date().toISOString(), took: 3 }) });
}
const ts = Math.floor(Date.now() / 1000) - 120;
const AWESOME = { USDBRL: { code: 'USD', codein: 'BRL', name: 'Dólar Americano/Real Brasileiro', high: '5.62', low: '5.55', varBid: '0.0312', pctChange: '0.56', bid: '5.6012', ask: '5.6020', timestamp: String(ts), create_date: '2026-12-30 14:30:00' }, EURBRL: { code: 'EUR', codein: 'BRL', name: 'Euro/Real Brasileiro', high: '6.15', low: '6.08', varBid: '-0.012', pctChange: '-0.2', bid: '6.10', ask: '6.11', timestamp: String(ts), create_date: '2026-12-30 14:30:00' } };
const MAIS = { GBPBRL: { code: 'GBP', bid: '7.1234', ask: '7.13', varBid: '0.02', pctChange: '0.28', high: '7.2', low: '7.05', timestamp: String(ts) }, JPYBRL: { code: 'JPY', bid: '0.03521', ask: '0.03525', varBid: '-0.0001', pctChange: '-0.28', high: '0.0353', low: '0.0351', timestamp: String(ts) },
  CHFBRL: { bid: '6.4', pctChange: '0.2', varBid: '0.01', timestamp: String(ts) }, CNYBRL: { bid: '0.77', pctChange: '0', varBid: '0', timestamp: String(ts) }, AUDBRL: { bid: '3.55', pctChange: '-0.1', varBid: '-0.003', timestamp: String(ts) }, CADBRL: { bid: '4.01', pctChange: '0.1', varBid: '0.004', timestamp: String(ts) }, ARSBRL: { bid: '0.0041', pctChange: '-2.38', varBid: '-0.0001', timestamp: String(ts) },
  // A fonte simulada tem HKD e SGD direto em reais; a rupia só contra o dólar (INR-USD) e o won só como USD-KRW.
  HKDBRL: { bid: '0.7201', ask: '0.721', varBid: '0.001', pctChange: '0.14', high: '0.73', low: '0.71', timestamp: String(ts) }, SGDBRL: { bid: '4.3105', pctChange: '0.05', varBid: '0.002', high: '4.33', low: '4.29', timestamp: String(ts) },
  INRUSD: { bid: '0.01165', pctChange: '-0.1', timestamp: String(ts) }, USDKRW: { bid: '1450', pctChange: '0.3', timestamp: String(ts) } };
let modoFx = 'ok'; const fxPedidos = [], ptaxPedidos = [];
// Como a AwesomeAPI: um par que não existe derruba a consulta inteira (404 CoinNotExists).
function awesome(route) {
  fxPedidos.push(route.request().url());
  if (modoFx === '429') return route.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '600' }, contentType: 'application/json', body: JSON.stringify({ status: 429, code: 'QuotaExceeded', message: 'limite' }) });
  if (modoFx === 'fora') return route.fulfill({ status: 503, headers: CORS, contentType: 'text/plain', body: 'fora do ar' });
  const tudo = { ...AWESOME, ...MAIS }, ks = route.request().url().split('/json/last/')[1].split(',').map(x => x.replace('-', ''));
  if (ks.some(k => !tudo[k])) return route.fulfill({ status: 404, headers: CORS, contentType: 'application/json', body: JSON.stringify({ status: 404, code: 'CoinNotExists', message: 'moeda nao encontrada' }) });
  route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(Object.fromEntries(ks.map(k => [k, tudo[k]]))) });
}
// PTAX: fechamento de ontem e de hoje (datas de Brasília), no formato da API Olinda.
const isoBR = ms => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10), hoje = isoBR(Date.now()), ontem = isoBR(Date.now() - 864e5);
const PTAXV = { USD: 5.5906, EUR: 6.0812, GBP: 7.1, JPY: 0.0352, CAD: 4.0, CHF: 6.39, AUD: 3.54 };
function ptax(route) {
  const u = decodeURIComponent(route.request().url()); ptaxPedidos.push(u); const k = /moeda='([A-Z]{3})'/.exec(u)?.[1], v = PTAXV[k];
  if (!v) return route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ value: [] }) });
  route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ '@odata.context': 'x', value: [
    { cotacaoCompra: v * 0.99, cotacaoVenda: v * 0.995, dataHoraCotacao: `${ontem} 13:05:29.947`, tipoBoletim: 'Fechamento' },
    { cotacaoCompra: v - 0.0006, cotacaoVenda: v, dataHoraCotacao: `${hoje} 13:04:29.947`, tipoBoletim: 'Fechamento' }] }) });
}
const GECKO = { bitcoin: { brl: 512345.67, usd: 91500, brl_24h_change: -2.345, usd_24h_change: -2.2, last_updated_at: ts }, ethereum: { brl: 19876.5, usd: 3550, brl_24h_change: 1.1, last_updated_at: ts },
  tether: { brl: 5.6015, usd: 1.0002, brl_24h_change: 0.02, last_updated_at: ts }, solana: { brl: 896.4, usd: 160.1, brl_24h_change: 4.5, last_updated_at: ts } };
let modoCg = 'ok'; const cgPedidos = [];
function gecko(route) {
  const u = new URL(route.request().url()); cgPedidos.push(u.searchParams.get('ids'));
  if (modoCg === '429') return route.fulfill({ status: 429, headers: CORS, contentType: 'application/json', body: JSON.stringify({ status: { error_code: 429, error_message: 'rate limit' } }) });
  route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(Object.fromEntries(u.searchParams.get('ids').split(',').filter(i => GECKO[i]).map(i => [i, GECKO[i]]))) });
}

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [], pedidos = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await p.clock.install(); // relógio simulado: o tempo corre normal, e fastForward pula minutos para testar a atualização ao vivo
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  // Respostas 401/404/429 simuladas fazem o navegador registrar "Failed to load resource": é esperado, não é erro do app.
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /brapi\.dev|awesomeapi|coingecko/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://brapi.dev/**', r => brapi(r, pedidos));
  await p.route('https://economia.awesomeapi.com.br/**', awesome);
  await p.route('https://olinda.bcb.gov.br/**', ptax);
  await p.route('https://api.coingecko.com/**', gecko);
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), foto = async n => shots && p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }), ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(500); };
  const lixo = async () => { const t = await main.innerText(); assert.ok(!/undefined|NaN|null|\[object|^false$/m.test(t), 'sem lixo na tela: ' + (t.match(/.{0,40}(undefined|NaN|null|\[object|^false$).{0,40}/m) || [''])[0]); };

  // 1. Sem token: as moedas aparecem (AwesomeAPI e PTAX), os ativos da carteira pedem o token; cripto chega.
  await ir('cotacoes');
  const moedas = main.locator('section.cot-moedas');
  await moedas.getByText('Dólar americano').waitFor(); await moedas.getByText(/Banco Central, PTAX de \d\d\/\d\d \(hoje\): R\$ 5,5906/).first().waitFor(); await main.getByText('Bitcoin', { exact: true }).waitFor();
  const tm = await moedas.innerText();
  assert.ok(/R\$ 5,6012/.test(tm) && /R\$ 6,1000/.test(tm), 'dólar e euro com 4 casas'); assert.ok(/\+R\$ 0,0312 \(\+0,56%\)/.test(tm) && /−R\$ 0,0120 \(−0,20%\)/.test(tm), 'variação com sinal');
  assert.ok(await moedas.locator('.cot-sobe').first().evaluate(e => getComputedStyle(e, '::before').borderBottomStyle === 'solid'), 'seta para cima (estilo)'); assert.equal(await moedas.locator('.cot-cai').count(), 1, 'euro em queda'); assert.ok(/mínima R\$ 5,5500 e máxima R\$ 5,6200/.test(tm), 'mínima e máxima');
  assert.ok(/AwesomeAPI, cotação comercial, às \d\d:\d\d/.test(tm), 'fonte e horário'); assert.ok(/boletim de fechamento/.test(tm), 'PTAX de fechamento');
  const fds = [0, 6].includes(new Date(Date.now() - 3 * 3600e3).getUTCDay());
  assert.ok(fds ? /Fim de semana/.test(tm) : /Atualizando ao vivo a cada 60 segundos/.test(tm), 'ritmo ao vivo'); assert.ok(/Última atualização às \d\d:\d\d:\d\d/.test(tm));
  assert.deepEqual(fxPedidos, ['https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL'], 'uma consulta para todas as moedas, sem chave');
  assert.equal(ptaxPedidos.length, 2); assert.ok(ptaxPedidos.every(u => u.startsWith('https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(')), 'PTAX na Olinda');
  assert.ok(/−2,35% em 24 horas/.test(await main.innerText()), 'queda do Bitcoin com sinal de menos'); assert.deepEqual(cgPedidos, ['bitcoin,ethereum'], 'padrão: Bitcoin e Ethereum numa consulta');
  assert.ok(/Em dólar: US\$ 91\.500,00/.test(await main.locator('section.cot-criptos').innerText()), 'preço em dólar'); assert.ok(await main.locator('section.cot-criptos a', { hasText: 'Powered by CoinGecko' }).getAttribute('href') === 'https://www.coingecko.com', 'atribuição com link');
  assert.ok((await main.getByText('precisa do token').count()) >= 1, 'ativos da carteira sem token');
  assert.equal(pedidos.filter(x => !LIVRES.includes(x.tk)).length, 0, 'sem token não pede ativos fora dos liberados');
  await lixo(); await foto('1-sem-token');
  // Ação de teste liberada sem token.
  await main.getByRole('button', { name: 'Ver PETR4' }).click(); await main.getByText('R$ 37,85').first().waitFor();
  assert.equal(pedidos.at(-1).tk, 'PETR4'); assert.equal(pedidos.at(-1).auth, '');
  assert.ok(/com atraso de pelo menos 15 min/.test(await main.innerText()));

  // Conversor: dólar para reais e de volta.
  const conv = main.locator('section.cot-conv');
  await conv.getByLabel('Valor em US$').fill('100'); assert.equal(await conv.getByLabel('Em reais (R$)').inputValue(), '560,12');
  await conv.getByLabel('Em reais (R$)').fill('1.120,24'); assert.equal(await conv.getByLabel('Valor em US$').inputValue(), '200,00');
  await conv.getByLabel('Cotação usada').selectOption('ptax'); assert.equal(await conv.getByLabel('Valor em US$').inputValue(), '200,38'); assert.ok(/PTAX de venda de hoje, Banco Central/.test(await conv.innerText()));
  assert.ok(/IOF de 3,5%/.test(await conv.innerText()) && await conv.getByRole('button', { name: /O que é/ }).count() === 0, 'aviso de turismo, spread e IOF');
  assert.ok(await moedas.getByRole('button', { name: 'O que é Câmbio e cotação?' }).count() === 1, 'termo câmbio do glossário');
  await foto('0-moedas');

  // Escolher moedas: libra e iene entram numa consulta só e a escolha fica no cofre.
  await moedas.getByRole('button', { name: 'Escolher moedas' }).click(); const dm = p.locator('dialog[open]');
  assert.equal(await dm.locator('input[name=m]').count(), 13, '12 mais negociadas e o peso argentino');
  await dm.getByLabel(/Libra esterlina/).check(); await dm.getByLabel(/Iene japonês/).check(); await dm.getByRole('button', { name: 'Salvar' }).click();
  await moedas.getByText('Libra esterlina').waitFor(); await moedas.getByText(/100 ienes = R\$\s?3,52/).waitFor();
  assert.equal(fxPedidos.at(-1), 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,JPY-BRL,GBP-BRL');
  assert.deepEqual(await p.evaluate(async () => (await import('/js/app.js')).app.state.cot.moedas), ['USD', 'EUR', 'JPY', 'GBP'], 'escolha guardada em cot.moedas');
  assert.ok(/R\$ 0,035210/.test(await moedas.innerText()), 'iene com 6 casas');

  // 2. Token: fica no cofre (não em localStorage) e vai no cabeçalho.
  await main.getByRole('button', { name: 'Colar meu token' }).click();
  const dlg = p.locator('dialog[open]'); await dlg.getByLabel('Token').fill('x'); await dlg.getByRole('button', { name: 'Salvar token' }).click(); await dlg.getByText(/não parece um token/).waitFor();
  await dlg.getByLabel('Token').fill('  tokenDeTeste123  '); await dlg.getByRole('button', { name: 'Salvar token' }).click();
  await main.getByText('128.450 pontos').waitFor(); await main.getByText(/R\$\s?20,00/).first().waitFor();
  const comToken = pedidos.filter(x => x.auth); assert.ok(comToken.length >= 3, 'Ibovespa e ativos da carteira'); assert.ok(comToken.every(x => x.auth === 'Bearer tokenDeTeste123' && !x.url.includes('token=')), 'token só no cabeçalho');
  const ls = await p.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join('\n')); assert.ok(!ls.includes('tokenDeTeste123') && !ls.includes('EXEM3'), 'token e lista fora do localStorage');
  assert.ok(/Consultas à brapi neste mês: \d+ de 1\.000/.test(await main.innerText()), 'contador do mês');
  assert.ok(/\+R\$\s?0,28 \(\+1,40%\)/.test(await main.innerText()), 'variação com sinal e cor');
  await lixo(); await foto('2-com-token');

  // 3. Atualizar agora dentro dos 30 minutos não gasta consultas.
  const antes = pedidos.length; await main.getByRole('button', { name: 'Atualizar agora' }).click(); await p.locator('#toast').getByText(/mais novas que o plano grátis oferece/).waitFor();
  assert.equal(pedidos.length, antes, 'respeita o intervalo de 30 minutos');

  // 4. Quantidade digitada e total da carteira acompanhada.
  await main.locator('.cot-item', { hasText: 'PETR4' }).getByRole('button', { name: /quantidade/i }).click();
  await p.locator('dialog[open]').getByLabel('Quantidade').fill('100'); await p.locator('dialog[open]').getByRole('button', { name: 'Salvar' }).click();
  await main.getByText(/100 cotas: R\$\s?3\.785,00/).waitFor(); await main.getByText(/Carteira acompanhada/).waitFor();

  // 5. Gráfico de 3 meses (1 consulta com range=3mo).
  await main.locator('.cot-item', { hasText: 'PETR4' }).getByRole('button', { name: 'Ver flutuação' }).click();
  await main.locator('svg.cot-graf').waitFor(); assert.equal(pedidos.at(-1).range, '3mo'); assert.equal(pedidos.at(-1).tk, 'PETR4');
  const det = await main.innerText(); assert.ok(/Variação no período/.test(det) && /Mínima/.test(det) && /Máxima/.test(det)); assert.ok(/mudou, em média, [\d,]+% de um dia para o outro/.test(det), 'volatilidade explicada');
  assert.ok(await main.getByRole('button', { name: 'O que é Volatilidade?' }).count() === 1, 'termo do glossário');
  await lixo(); await foto('3-grafico');
  await main.getByRole('button', { name: 'Voltar para a lista' }).click(); await main.getByText('Seus ativos').waitFor();

  // 6. Atualizar valores da carteira com as cotações.
  const bt = main.getByRole('button', { name: 'Atualizar valores da carteira com as cotações' });
  if (await bt.count()) { await bt.click(); const d2 = p.locator('dialog[open]'); await d2.getByText(/vai ser trocado/).waitFor(); await d2.getByRole('button', { name: 'Atualizar valores' }).click(); await p.locator('#toast').getByText(/atualizad/).waitFor(); }
  else console.log('(os ativos fictícios não têm quantidade: a troca de valores não aparece)');

  // 7. Visão geral: só o que está na memória, sem consultas.
  const n0 = pedidos.length; await ir('visao'); await p.locator('main').getByRole('heading', { name: 'Cotações' }).waitFor();
  assert.ok(/Carteira acompanhada hoje: |ativos? acompanhados? hoje/.test(await main.innerText())); assert.equal(pedidos.length, n0, 'Visão geral não consulta a brapi');
  await foto('4-visao');

  // 8. Erros: ativo inexistente e limite estourado.
  await ir('cotacoes');
  await main.getByRole('button', { name: 'Acompanhar outro ativo' }).click(); await p.locator('dialog[open]').getByLabel('Código de negociação').fill('ZZZZ3'); await p.locator('dialog[open]').getByRole('button', { name: 'Acompanhar' }).click();
  await main.getByText(/Não encontrei ZZZZ3 na brapi/).waitFor();
  modo = 'limite';
  await main.getByRole('button', { name: 'Acompanhar outro ativo' }).click(); await p.locator('dialog[open]').getByLabel('Código de negociação').fill('BBAS3'); await p.locator('dialog[open]').getByRole('button', { name: 'Acompanhar' }).click();
  await main.getByText(/limite de consultas foi atingido/).first().waitFor();
  const n1 = pedidos.length; await main.getByRole('button', { name: 'Atualizar agora' }).click(); await p.waitForTimeout(400); assert.equal(pedidos.length, n1, 'depois do limite não insiste');
  await lixo(); await foto('5-erros');
  assert.ok(/Não é tempo real\./.test(await main.innerText()) && /Conteúdo educativo, não é recomendação de investimento\./.test(await main.innerText()), 'rodapé');

  // 9. Moedas ao vivo com o relógio simulado: atualiza sozinho, pausa oculto, PTAX como reserva, recuo em 429.
  if (!fds) {
    let n = fxPedidos.length; await p.clock.fastForward(61000); await p.waitForTimeout(300); assert.equal(fxPedidos.length, n + 1, 'atualizou sozinho depois de 1 minuto');
    n = fxPedidos.length; await p.clock.fastForward(20000); await p.waitForTimeout(200); assert.equal(fxPedidos.length, n, 'nada antes do minuto');
    const oculto = v => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await oculto('hidden'); n = fxPedidos.length; await p.clock.fastForward(5 * 60000); await p.waitForTimeout(300); assert.equal(fxPedidos.length, n, 'parado com o app oculto');
    assert.ok(/Atualização pausada/.test(await moedas.innerText()), 'mostra que pausou');
    await oculto('visible'); await p.waitForTimeout(400); assert.equal(fxPedidos.length, n + 1, 'voltou a atualizar ao ficar visível');
    // AwesomeAPI fora do ar: moeda nova aparece pela PTAX do Banco Central.
    modoFx = 'fora'; await moedas.getByRole('button', { name: 'Escolher moedas' }).click(); await p.locator('dialog[open]').getByLabel(/Franco suíço/).check(); await p.locator('dialog[open]').getByRole('button', { name: 'Salvar' }).click();
    const chf = moedas.locator('.cot-moeda', { hasText: 'Franco suíço' }); await chf.getByText(/Banco Central, PTAX de \d\d\/\d\d \(a cotação comercial não respondeu/).waitFor(); assert.ok(/R\$ 6,3900/.test(await chf.innerText()), 'preço da PTAX');
    await moedas.getByText(/A AwesomeAPI está com problema agora/).waitFor(); await foto('6-ptax-reserva');
    // 429: espera o Retry-After (600 s) e não insiste, nem pelo botão.
    modoFx = '429'; await p.clock.fastForward(61000); await p.waitForTimeout(300); await moedas.getByText(/pediu para esperar/).waitFor(); n = fxPedidos.length;
    await p.clock.fastForward(5 * 60000); await p.waitForTimeout(300); await moedas.getByRole('button', { name: 'Atualizar moedas' }).click(); await p.waitForTimeout(200); assert.equal(fxPedidos.length, n, 'recuo respeitado');
    modoFx = 'ok'; await p.clock.fastForward(6 * 60000); await p.waitForTimeout(400); assert.equal(fxPedidos.length, n + 1, 'depois do recuo volta');
    await moedas.getByText(/Atualizando ao vivo/).waitFor();
    // Fora da tela, nada.
    await ir('lancamentos'); n = fxPedidos.length; await p.clock.fastForward(3 * 60000); await p.waitForTimeout(300); assert.equal(fxPedidos.length, n, 'fora da tela não consulta');
    // Visão geral: as moedas aparecem no cartão da carteira e também se atualizam.
    await ir('visao'); await main.locator('.cot-mini').getByText('Dólar americano').waitFor(); n = fxPedidos.length;
    await p.clock.fastForward(61000); await p.waitForTimeout(300); assert.equal(fxPedidos.length, n + 1, 'Visão geral ao vivo'); await foto('7-visao-moedas');
  } else console.log('(fim de semana: o teste do relógio ao vivo foi pulado)');

  // A sessão vale 45 minutos (aviso aos 40): os saltos do relógio vão de minuto em minuto e tocam em "Continuar conectado" quando o aviso aparece.
  const ff = async ms => { while (ms > 0) { const d = Math.min(ms, 60000); ms -= d; await p.clock.fastForward(d); await p.waitForTimeout(60); const b = p.getByRole('button', { name: 'Continuar conectado' }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(100); } } await p.waitForTimeout(250); };
  await ff(1000);
  // 10. As 12 moedas mais negociadas: busca na lista, pares descobertos sozinhos (direto em reais ou via dólar), no máximo 2 consultas por rodada.
  await ir('cotacoes'); await moedas.getByRole('button', { name: 'Escolher moedas' }).click(); const de = p.locator('dialog[open]');
  await de.getByLabel('Procurar').fill('won'); assert.equal(await de.locator('label.marca-linha:visible').count(), 1, 'busca na lista'); await de.getByLabel(/Won sul-coreano/).check();
  await de.getByLabel('Procurar').fill(''); for (const n of [/Dólar de Hong Kong/, /Dólar de Singapura/, /Rupia indiana/]) await de.getByLabel(n).check();
  await de.getByRole('button', { name: 'Salvar' }).click(); await moedas.locator('.cot-moeda', { hasText: 'Dólar de Hong Kong' }).getByText('R$ 0,7201').waitFor({ timeout: 4000 }).catch(() => {});
  const n10 = fxPedidos.length;
  for (let i = 0; i < 12 && !(await moedas.locator('.cot-moeda', { hasText: 'Won sul-coreano' }).getByText(/calculado via dólar/).count()); i++) { await ff(11000); await p.waitForTimeout(250); }
  const won = moedas.locator('.cot-moeda', { hasText: 'Won sul-coreano' }), rup = moedas.locator('.cot-moeda', { hasText: 'Rupia indiana' });
  await won.getByText(/calculado via dólar/).waitFor(); await rup.getByText(/calculado via dólar/).waitFor();
  assert.ok(/R\$ 0,003863/.test(await won.innerText()), 'won = dólar em reais ÷ wons por dólar'); assert.ok(/R\$ 0,065254/.test(await rup.innerText()), 'rupia = rupia em dólar × dólar em reais');
  assert.ok(/100 wons = R\$\s?0,39/.test(await won.innerText())); assert.ok(/O Banco Central não publica PTAX desta moeda/.test(await won.innerText()));
  assert.ok(/mínima R\$ 4,2900 e máxima R\$ 4,3300/.test(await moedas.locator('.cot-moeda', { hasText: 'Dólar de Singapura' }).innerText()), 'mínima e máxima do par direto');
  const doTeste = fxPedidos.slice(n10).map(u => u.split('/json/last/')[1]);
  assert.ok(doTeste.length <= 2 * 9, 'no máximo 2 consultas por rodada: ' + doTeste.join(' | '));
  await ff(61000); await p.waitForTimeout(400);
  assert.equal(fxPedidos.at(-1).split('/json/last/')[1], 'USD-BRL,EUR-BRL,JPY-BRL,GBP-BRL,CHF-BRL,HKD-BRL,SGD-BRL,INR-USD,USD-KRW', 'depois de aprender, uma consulta só para todas');
  // Filtro na tela (aparece com mais de 3 moedas).
  const fm = moedas.getByLabel('Filtrar moedas'); await fm.fill('singapura'); assert.equal(await moedas.locator('.cot-moeda:visible').count(), 1);
  await fm.fill('zzz'); await moedas.getByText('Nenhuma moeda escolhida combina com o filtro.').waitFor(); await fm.fill(''); assert.equal(await moedas.locator('.cot-moeda:visible').count(), 9);
  await lixo(); await foto('8-doze-moedas');

  // 11. Criptomoedas: escolher, guardar, uma consulta só, stablecoin marcada.
  const cripto = main.locator('section.cot-criptos');
  await cripto.getByRole('button', { name: 'Escolher criptomoedas' }).click(); const dc = p.locator('dialog[open]');
  assert.equal(await dc.locator('input[name=c]').count(), 12, 'as 12 maiores'); await dc.getByLabel(/Tether/).check(); await dc.getByLabel(/Solana/).check(); await dc.getByRole('button', { name: 'Salvar' }).click();
  await ff(61000); await cripto.getByText('Tether').waitFor(); await cripto.locator('.cot-cripto', { hasText: 'Solana' }).getByText('R$ 896,40').waitFor();
  assert.equal(cgPedidos.at(-1), 'bitcoin,ethereum,tether,solana', 'uma consulta para as escolhidas');
  assert.deepEqual(await p.evaluate(async () => (await import('/js/app.js')).app.state.cot.criptos), ['BTC', 'ETH', 'USDT', 'SOL'], 'escolha guardada em cot.criptos');
  assert.ok(/Stablecoin, acompanha o dólar/.test(await cripto.locator('.cot-cripto', { hasText: 'Tether' }).innerText())); assert.ok(/\+4,50% em 24 horas/.test(await cripto.innerText()));
  assert.ok(/Criptomoedas são muito voláteis/.test(await cripto.innerText()) && /Conteúdo educativo, não é recomendação de investimento\./.test(await cripto.innerText()), 'avisos');
  // Atualiza sozinho a cada 10 minutos; 429 espera 20 minutos.
  let g = cgPedidos.length; await ff(5 * 60000); await p.waitForTimeout(300); assert.equal(cgPedidos.length, g, 'nada antes dos 10 minutos');
  await ff(5 * 60000 + 2000); await p.waitForTimeout(400); assert.equal(cgPedidos.length, g + 1, 'atualizou sozinho em 10 minutos');
  modoCg = '429'; await ff(10 * 60000 + 2000); await p.waitForTimeout(400); await cripto.getByText(/A CoinGecko pediu para esperar/).waitFor(); g = cgPedidos.length;
  await ff(15 * 60000); await p.waitForTimeout(300); assert.equal(cgPedidos.length, g, 'recuo de 20 minutos'); assert.ok(/R\$ 896,40/.test(await cripto.innerText()), 'continua mostrando a última');
  modoCg = 'ok'; await ff(6 * 60000); await p.waitForTimeout(400); assert.equal(cgPedidos.length, g + 1, 'depois do recuo volta'); await cripto.getByText(/Atualiza a cada 10 minutos/).waitFor();
  // Conversor com cripto: de reais para bitcoin, com 8 casas; a escolha da cotação some.
  await conv.getByLabel('Moeda ou criptomoeda').selectOption('BTC'); await conv.getByLabel('Em reais (R$)').fill('1.000'); assert.equal(await conv.getByLabel('Quantidade de BTC').inputValue(), '0,00195181');
  assert.ok(!(await conv.getByLabel('Cotação usada').isVisible()), 'sem PTAX para cripto'); assert.ok(/1 BTC = R\$ 512\.345,67 \(CoinGecko/.test(await conv.innerText()));
  await conv.getByLabel('Moeda ou criptomoeda').selectOption('KRW'); await conv.getByLabel('Valor em ₩').fill('10000'); assert.equal(await conv.getByLabel('Em reais (R$)').inputValue(), '38,63'); assert.ok(/calculada via dólar/.test(await conv.innerText()));
  await lixo(); await foto('9-criptos');
  // Escuro.
  await p.evaluate(() => { document.documentElement.dataset.tema = 'escuro'; }); await p.waitForTimeout(200); await foto('10-escuro');
  await cripto.getByRole('button', { name: 'Escolher criptomoedas' }).click(); await p.waitForTimeout(200); await foto('11-escolher-escuro'); await p.locator('dialog[open]').getByRole('button', { name: 'Cancelar' }).click();
  await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; });


  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('cotacoes');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Dólar americano agora.*R\$ 5,6012/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK: moedas sem token (${fxPedidos.length} consultas à AwesomeAPI, ${ptaxPedidos.length} à PTAX, ${cgPedidos.length} à CoinGecko), 12 moedas com pares descobertos, 12 criptomoedas, conversor, ao vivo, pausa, reserva, recuo, token no cabeçalho, cache de 30 min, gráfico, carteira, Visão geral e erros (${pedidos.length} consultas à brapi), sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
