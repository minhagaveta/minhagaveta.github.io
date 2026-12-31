// Fumaça de "Funções que aparecem": as escolhas escondem cartões e abas; "Mostrar todas" e a busca continuam achando tudo.
// Uso: CHROME=/tmp/chromium node tests/fumaca-funcoes.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `funcoes-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async k => { await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  await vai('funcoes');
  ok(await main.locator('h1').first().innerText() === 'Funções que aparecem', 'tela abre');
  ok(await main.locator('.fn-lista input[type=checkbox]').count() === 9, 'nove perguntas');
  ok(await main.locator('.grupo-aba[aria-current=page]').innerText() === 'Funções que aparecem', 'aba dentro de Conta e segurança');
  await semLixo(); await largura(); await foto('tela');
  await vai('hub-renda'); const antes = await main.locator('a.hub-cartao').count();
  await vai('funcoes'); await main.locator('#fn-carro').check(); await main.locator('#fn-salvar').click(); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#visao', 'salvar volta à Visão geral');
  const fn = await p.evaluate(() => import('./js/app.js').then(m => m.app.state.funcoes));
  ok(fn.resp && fn.tem.carro === true && fn.tem.filhos === false, 'escolhas gravadas: ' + JSON.stringify(fn.tem));
  await vai('hub-renda');
  ok(await main.locator('a.hub-cartao', { hasText: 'Autônomo e MEI' }).count() === 0, 'Autônomo e MEI some quando não marcado');
  ok(await main.locator('a.hub-cartao', { hasText: 'Declaração do IR' }).count() === 1, 'Declaração do IR continua');
  ok(await main.locator('a.hub-cartao').count() < antes, `menos cartões em Renda e IR (${antes} para ${await main.locator('a.hub-cartao').count()})`);
  await vai('dividir');
  const abas = await main.locator('.grupo-aba').allInnerTexts();
  ok(!abas.includes('Mesada'), 'Casa e família sem a aba Mesada: ' + abas.join(', '));
  await vai('mesada'); ok(await main.locator('h1').first().isVisible(), 'a tela da mesada continua abrindo pelo endereço');
  // a busca acha tudo
  await vai('visao'); await p.keyboard.press('Control+k'); await p.locator('dialog.busca').waitFor(); await p.locator('#busca-geral').fill('mei'); await p.waitForTimeout(300);
  ok(await p.locator('dialog.busca [role=option]', { hasText: 'Autônomo e MEI' }).count() >= 1, 'a busca ainda acha Autônomo e MEI');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  // mostrar todas
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  await vai('funcoes'); await main.locator('#fn-todas').check(); await p.waitForTimeout(300);
  await vai('hub-renda'); ok(await main.locator('a.hub-cartao', { hasText: 'Autônomo e MEI' }).count() === 1, 'Mostrar todas traz o cartão de volta');
  await foto('todas');
  // Cadastro novo: o último passo é o perfil de funções.
  const c2 = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p2 = await c2.newPage(); p2.setDefaultTimeout(8000);
  p2.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p2.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p2.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p2.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p2.goto(url);
  await p2.getByRole('tab', { name: 'Criar conta' }).click(); await p2.getByLabel('E-mail').fill('teste@exemplo.com'); await p2.getByLabel('Crie uma senha').fill(PW); await p2.getByLabel('Repita a senha').fill(PW); for (const c of await p2.locator('form input[type=checkbox]').all()) await c.check(); await p2.getByRole('button', { name: 'Criar conta' }).click();
  await p2.getByRole('checkbox', { name: /Guardei/ }).check(); await p2.getByRole('button', { name: 'Continuar' }).click();
  await p2.waitForTimeout(800);
  ok(await p2.evaluate(() => location.hash) === '#funcoes', 'depois do cadastro abre o perfil de funções');
  ok(await p2.locator('main h1').first().innerText() === 'Seu perfil na Gaveta', 'título do último passo do cadastro');
  await p2.locator('#fn-inss').check(); await p2.locator('#fn-salvar').click(); await p2.waitForTimeout(600);
  ok(await p2.evaluate(() => location.hash) === '#visao' && await p2.getByText('Comece por aqui').isVisible(), 'Começar a usar leva à Visão geral');
  ok(await p2.evaluate(() => import('./js/app.js').then(m => m.app.state.funcoes.tem.inss === true && !!m.app.state.funcoes.resp)), 'perfil gravado no cadastro');
  await c2.close();
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: funções que aparecem escondem cartões e abas, a busca acha tudo e "Mostrar todas" volta, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
