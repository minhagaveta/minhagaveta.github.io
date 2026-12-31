// Fumaça da tela "Se eu perder o emprego" (pista de pouso): conta, saque-aniversário, mês a mês, modo crise e Simulação/Aconteceu.
// Uso: CHROME=/tmp/chromium node tests/fumaca-pouso.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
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
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `pouso-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const st = () => p.evaluate(() => import('./js/app.js').then(m => m.app.state.pouso));

  await p.evaluate(() => { location.hash = 'pouso'; }); await p.waitForTimeout(600);
  assert.equal(await main.locator('h1').first().innerText(), 'Se eu perder o emprego');
  await p.locator('#po-sal').fill('3.000,00'); await p.locator('#po-adm').fill('2022-01-10'); await p.locator('#po-sai').fill('2026-12-15');
  await p.locator('#po-fgts').fill('10.000,00'); await p.locator('#po-ess').fill('3.000,00');
  await main.getByText('Não', { exact: true }).click();
  await main.locator('#po-frase', { hasText: /Você aguenta (cerca de \d+ (mês|meses)|mais de 3 anos)/ }).waitFor();
  await main.getByText(/Seguro-desemprego \(5 parcelas de R\$\s?2\.166,66\)/).waitFor();
  await main.getByText(/FGTS que dá para sacar na saída/).waitFor();
  const a = await st(); assert.equal(a.admissao, '2022-01-10'); assert.equal(a.fgts, 1000000); assert.equal(a.aniv, 'nao'); assert.equal(a.essencialManual, 300000);
  await main.getByText('Ver mês a mês').click(); assert.ok(await main.locator('.po-barra').count() >= 2);
  await semLixo(); await largura(); await foto('pista');
  // Saque-aniversário: na demissão só a multa.
  await main.getByText('Sim', { exact: true }).click(); await main.getByText(/na demissão sai só a multa/).first().waitFor(); await p.locator('#po-mesaniv').waitFor();
  await main.getByText('Não sei', { exact: true }).click(); await main.getByText(/Se você estiver no saque-aniversário, na demissão só sai a multa/).waitFor();
  // Pedido de demissão: sem seguro.
  await p.locator('#po-tipo').selectOption('pedido'); await main.getByText('Quem pede demissão não tem seguro-desemprego.').waitFor();
  await p.locator('#po-tipo').selectOption('semJusta');
  await p.locator('#po-fgts').fill('abc'); await main.getByText(/Confira o saldo do FGTS/).waitFor(); await p.locator('#po-fgts').fill('10.000,00');
  // Modo crise: liga com confirmação, guarda { ativo, desde, cortes } e desliga.
  await main.locator('#po-crise-frase', { hasText: /Só com o essencial/ }).waitFor();
  await main.getByRole('button', { name: 'Ligar modo crise' }).click();
  await p.locator('dialog[open]').getByRole('button', { name: 'Ligar modo crise' }).click(); await p.waitForTimeout(500);
  await main.getByText(/Modo crise ligado desde/).waitFor();
  let cr = (await st()).crise; assert.equal(cr.ativo, true); assert.match(cr.desde, /^\d{4}-\d{2}-\d{2}$/); assert.ok(Array.isArray(cr.cortes) && cr.cortes.length > 0, JSON.stringify(cr));
  assert.equal(await p.locator('#po-ess').inputValue(), '3.000,00', 'os dados continuam depois de salvar');
  await semLixo(); await largura(); await foto('crise');
  await main.getByRole('button', { name: 'Desligar modo crise' }).click(); await p.locator('dialog[open]').getByRole('button', { name: 'Desligar' }).click(); await p.waitForTimeout(500);
  cr = (await st()).crise; assert.deepEqual(cr, { ativo: false, desde: '', cortes: [] });
  // Aconteceu: liga os lembretes de prazo.
  await main.getByText('Aconteceu: perdi o emprego').click(); await p.waitForTimeout(500);
  assert.equal((await st()).modo, 'real'); await main.getByText(/no 7º dia, que já dá para pedir o seguro/).waitFor();
  const l = await p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/pouso-calc.js')]).then(([m, P]) => P.lembretes(m.app.state, '2026-12-01', '2027-05-01')));
  assert.deepEqual(l.map(x => x.data), ['2026-12-22', '2026-12-25', '2027-03-25']);
  await semLixo(); await largura(); await foto('aconteceu');

  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('pouso');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Você aguenta/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('pouso');
  }
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: pista de pouso, saque-aniversário, mês a mês, modo crise e Aconteceu, sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
