// Fumaça dos endereços antigos: cada tela que foi fundida abre a tela nova, no modo certo, sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-redireciona.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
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
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `redireciona-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');

  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  await p.evaluate(() => localStorage.removeItem('gaveta-sem-redirecionar'));
  const MAPA = [['colar', 'trazer'], ['boleto', 'trazer'], ['importar', 'trazer'], ['bancos', 'trazer'], ['contas', 'compromissos'], ['recorrentes', 'compromissos'], ['cartoes', 'compromissos'],
    ['centros', 'lancamentos'], ['duplicados', 'lancamentos'], ['anuais', 'metas'], ['desafios', 'metas'], ['emprestimos', 'dividas'], ['cobrancas', 'contratos'], ['rendafixa', 'simuladores'],
    ['imovel', 'simuladores'], ['independencia', 'simuladores'], ['irpf', 'imposto'], ['impostos', 'imposto'], ['clt', 'trabalho'], ['pouso', 'trabalho'], ['autonomo', 'trabalho'],
    ['glossario', 'tutorial'], ['ajuda', 'tutorial'], ['sobre', 'tutorial'], ['conta', 'seguranca'], ['trava', 'seguranca'], ['notificacoes', 'seguranca'], ['antigolpe', 'seguranca'], ['funcoes', 'seguranca']];
  for (const [velha, nova] of MAPA) {
    await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(250);
    await p.evaluate(k => { location.hash = k; }, velha); await p.waitForTimeout(650);
    const h = await p.evaluate(() => location.hash);
    ok(h === '#' + nova, `#${velha} abre #${nova} (${h})`);
    ok(await main.locator('h1').first().isVisible(), `#${velha}: título visível`);
    await semLixo(); await largura();
  }
  // pelo app.ir, com parâmetros
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('ferramentas', { ferramenta: 'dividas' }))); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#dividas', 'Ferramentas > dívidas abre Dívidas e empréstimos');
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('ferramentas', { ferramenta: 'semanas' }))); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#metas', '52 semanas abre Metas');
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('ferramentas'))); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#ferramentas', 'Todas as ferramentas continua');
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('colar', { texto: 'Compra aprovada R$ 45,90 MERCADO BOM' }))); await p.waitForTimeout(700);
  ok(await p.evaluate(() => location.hash) === '#trazer' && /45,90/.test(await main.innerText()), 'texto colado chega no Trazer do banco');
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: ${MAPA.length} endereços antigos abrem a tela fundida, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
