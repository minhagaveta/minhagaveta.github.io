// Fumaça da tela Cotações com a brapi, a AwesomeAPI e a CoinGecko simuladas (page.route): sem token, token, lista, gráfico, carteira, Visão geral e erros.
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
const GECKO = { bitcoin: { brl: 512345.67, brl_24h_change: -2.345, last_updated_at: ts }, ethereum: { brl: 19876.5, brl_24h_change: 1.1, last_updated_at: ts } };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [], pedidos = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  // Respostas 401/404/429 simuladas fazem o navegador registrar "Failed to load resource": é esperado, não é erro do app.
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /brapi\.dev/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://brapi.dev/**', r => brapi(r, pedidos));
  await p.route('https://economia.awesomeapi.com.br/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(AWESOME) }));
  await p.route('https://api.coingecko.com/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(GECKO) }));
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=10,GOOGLE_CLIENT_ID="";' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), foto = async n => shots && p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }), ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(500); };
  const lixo = async () => { const t = await main.innerText(); assert.ok(!/undefined|NaN|null|\[object/.test(t), 'sem lixo na tela: ' + (t.match(/.{0,40}(undefined|NaN|null|\[object).{0,40}/) || [''])[0]); };

  // 1. Sem token: os ativos da carteira pedem o token; referências do dia chegam (dólar, euro, Bitcoin, Ethereum).
  await ir('cotacoes');
  await main.getByText('Dólar comercial').waitFor(); await main.getByText('Bitcoin', { exact: true }).waitFor();
  assert.ok(/R\$\s?5,60/.test(await main.innerText()), 'dólar 5,60'); assert.ok(/−2,35% em 24 horas/.test(await main.innerText()), 'queda do Bitcoin com sinal de menos');
  assert.ok((await main.getByText('precisa do token').count()) >= 1, 'ativos da carteira sem token');
  assert.equal(pedidos.filter(x => !LIVRES.includes(x.tk)).length, 0, 'sem token não pede ativos fora dos liberados');
  await lixo(); await foto('1-sem-token');
  // Ação de teste liberada sem token.
  await main.getByRole('button', { name: 'Ver PETR4' }).click(); await main.getByText('R$ 37,85').first().waitFor();
  assert.equal(pedidos.at(-1).tk, 'PETR4'); assert.equal(pedidos.at(-1).auth, '');
  assert.ok(/com atraso de pelo menos 15 min/.test(await main.innerText()));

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

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK: sem token, token no cabeçalho, cache de 30 min, gráfico, carteira, Visão geral e erros (${pedidos.length} consultas simuladas), sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
