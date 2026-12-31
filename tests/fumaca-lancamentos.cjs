// Fumaça de "Lançamentos" com modos: Lista, Por centro (Centros de custo) e Parecem repetidos (Revisar duplicados).
// Uso: CHROME=/tmp/chromium node tests/fumaca-lancamentos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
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
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `lancamentos-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  for (const css of ['css/trazer.css', 'css/compromissos.css']) await p.addStyleTag({ url: url + css });
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async (k, params) => { if (params) await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params)), [k, params]); else await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const modoAtual = async () => (await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText()).trim();
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };

  await vai('lancamentos');
  ok(await main.locator('h1').first().innerText() === 'Lançamentos', 'tela abre');
  const rot = await main.locator('nav.modos .grupo-aba').allInnerTexts();
  ok(rot.length === 3 && rot[0] === 'Lista' && rot[1] === 'Por centro' && /^Parecem repetidos/.test(rot[2]), 'modos: ' + rot.join(' | '));
  ok(await main.locator('#busca').isVisible() && await main.locator('#filtro').isVisible() && await main.locator('#periodo').isVisible(), 'lista com busca e filtros');
  ok(await main.getByRole('button', { name: 'Incluir lançamento' }).first().isVisible(), 'Incluir lançamento continua');
  await semLixo(); await largura(); await foto('lista');
  // Por centro
  await main.locator('nav.modos .grupo-aba', { hasText: 'Por centro' }).click(); await p.waitForTimeout(400);
  ok(await modoAtual() === 'Por centro' && await p.evaluate(() => location.hash) === '#lancamentos', 'Por centro na mesma tela');
  ok(await main.getByRole('button', { name: /^Renomear/ }).first().isVisible() && await main.getByRole('button', { name: 'Novo centro de custo' }).first().isVisible(), 'renomear e criar centro continuam');
  ok((await main.textContent()).includes('Regras aprendidas'), 'regras aprendidas continuam em Ver detalhes');
  ok(await main.locator('#mes').isVisible(), 'seletor de mês continua');
  await semLixo(); await largura(); await foto('centros');
  const btn = main.getByRole('button', { name: /^Ver lançamentos de / }).first(), nome = (await btn.getAttribute('aria-label')).replace('Ver lançamentos de ', '');
  await btn.click(); await p.waitForTimeout(500);
  ok(await modoAtual() === 'Lista' && await main.locator('#filtro option:checked').innerText() === nome, `Ver lançamentos filtra a lista por ${nome}`);
  // Parecem repetidos: cria um par (o mesmo gasto lançado à mão)
  await p.evaluate(() => import('./js/app.js').then(m => { const s = m.app.state, x = s.tx.find(t => t.amount < 0 && !t.manual); s.tx.push({ ...x, id: 'dup-teste', src: 'manual', manual: true, account: 'Manual', fitid: '', importId: '', time: '' }); m.app.salvar(); }));
  await vai('lancamentos', { modo: 'lista' });
  ok(/Parecem repetidos \(\d+\)/.test(await main.locator('nav.modos').innerText()), 'o modo mostra quantos pares');
  await main.locator('nav.modos .grupo-aba', { hasText: 'Parecem repetidos' }).click(); await p.waitForTimeout(400);
  ok(await modoAtual() !== 'Lista' && await main.locator('.dup-par').count() >= 1, 'pares aparecem no modo Parecem repetidos');
  ok(await main.getByText('É o mesmo: ficar com este').first().isVisible() && await main.getByText('São diferentes: manter os dois').first().isVisible(), 'ações dos pares continuam');
  ok((await main.textContent()).includes('Como a Gaveta decide que dois lançamentos são o mesmo'), 'explicação continua');
  await semLixo(); await largura(); await foto('repetidos');
  await main.getByText('É o mesmo: ficar com este').first().click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => location.hash) === '#lancamentos' && await main.getByRole('button', { name: 'Desfazer o último' }).isVisible(), 'resolver fica nesta tela e oferece Desfazer o último');
  for (const k of ['centros', 'duplicados']) { await vai(k); ok(await main.locator('h1').first().isVisible(), `rota antiga ${k} continua abrindo`); }

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: Lançamentos tem Lista, Por centro e Parecem repetidos, e as rotas antigas continuam, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
