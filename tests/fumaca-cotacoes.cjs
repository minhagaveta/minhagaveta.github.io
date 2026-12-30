// Fumaça da tela Cotações com a brapi, a AwesomeAPI, a PTAX (Banco Central) e a CoinGecko simuladas (page.route): sem token, moedas ao vivo
// com relógio simulado (pausa oculto, recuo em 429, PTAX como reserva), conversor, token, lista, gráfico, carteira, Visão geral e erros.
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
const MAIS = { GBPBRL: { code: 'GBP', bid: '7.1234', ask: '7.13', varBid: '0.02', pctChange: '0.28', high: '7.2', low: '7.05', timestamp: String(ts) }, JPYBRL: { code: 'JPY', bid: '0.03521', ask: '0.03525', varBid: '-0.0001', pctChange: '-0.28', high: '0.0353', low: '0.0351', timestamp: String(ts) } };
let modoFx = 'ok'; const fxPedidos = [], ptaxPedidos = [];
function awesome(route) {
  fxPedidos.push(route.request().url());
  if (modoFx === '429') return route.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '600' }, contentType: 'application/json', body: JSON.stringify({ status: 429, code: 'QuotaExceeded', message: 'limite' }) });
  if (modoFx === 'fora') return route.fulfill({ status: 503, headers: CORS, contentType: 'text/plain', body: 'fora do ar' });
  route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ ...AWESOME, ...MAIS }) });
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
const GECKO = { bitcoin: { brl: 512345.67, brl_24h_change: -2.345, last_updated_at: ts }, ethereum: { brl: 19876.5, brl_24h_change: 1.1, last_updated_at: ts } };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [], pedidos = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await p.clock.install(); // relógio simulado: o tempo corre normal, e fastForward pula minutos para testar a atualização ao vivo
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  // Respostas 401/404/429 simuladas fazem o navegador registrar "Failed to load resource": é esperado, não é erro do app.
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /brapi\.dev|awesomeapi/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://brapi.dev/**', r => brapi(r, pedidos));
  await p.route('https://economia.awesomeapi.com.br/**', awesome);
  await p.route('https://olinda.bcb.gov.br/**', ptax);
  await p.route('https://api.coingecko.com/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(GECKO) }));
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), foto = async n => shots && p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }), ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(500); };
  const lixo = async () => { const t = await main.innerText(); assert.ok(!/undefined|NaN|null|\[object/.test(t), 'sem lixo na tela: ' + (t.match(/.{0,40}(undefined|NaN|null|\[object).{0,40}/) || [''])[0]); };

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
  assert.ok(/−2,35% em 24 horas/.test(await main.innerText()), 'queda do Bitcoin com sinal de menos');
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
  await dm.getByLabel(/Libra esterlina/).check(); await dm.getByLabel(/Iene japonês/).check(); await dm.getByRole('button', { name: 'Salvar' }).click();
  await moedas.getByText('Libra esterlina').waitFor(); await moedas.getByText(/100 ienes = R\$\s?3,52/).waitFor();
  assert.equal(fxPedidos.at(-1), 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,GBP-BRL,JPY-BRL');
  assert.deepEqual(await p.evaluate(async () => (await import('/js/app.js')).app.state.cot.moedas), ['USD', 'EUR', 'GBP', 'JPY'], 'escolha guardada em cot.moedas');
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

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK: moedas sem token (${fxPedidos.length} consultas à AwesomeAPI, ${ptaxPedidos.length} à PTAX), conversor, ao vivo, pausa, reserva, recuo, token no cabeçalho, cache de 30 min, gráfico, carteira, Visão geral e erros (${pedidos.length} consultas à brapi), sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
