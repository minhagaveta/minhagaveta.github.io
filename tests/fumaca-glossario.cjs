// Teste de interação do glossário (balão, busca, trilha, guias). Uso: CHROME=/tmp/chromium node tests/fumaca-glossario.cjs [pasta]
// Teste de fumaça: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
// Uso: CHROME=/tmp/chromium node tests/fumaca.cjs [pasta-de-imagens|-] tela1 tela2 ...   (sem telas: visita todas do menu)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/^Failed to load resource: net::ERR_/.test(m.text()) && errs.push('console: ' + m.text())); // rede bloqueada no teste
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const shot = async n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
  // 1. botão i na Carteira abre o balão e leva ao glossário
  await p.evaluate(() => { location.hash = 'carteira'; }); await p.waitForTimeout(400);
  const bi = p.getByRole('button', { name: /O que é Liquidez\?/ }).first(); await bi.click();
  const bal = p.locator('dialog.glos-balao'); await bal.waitFor(); await shot('balao');
  ok((await bal.innerText()).includes('Em uma frase'), 'balão mostra Em uma frase');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await bal.count() === 0, 'Esc fecha o balão');
  await bi.click(); await bal.waitFor(); await p.mouse.click(5, 5); await p.waitForTimeout(200); ok(await bal.count() === 0, 'toque fora fecha o balão');
  await bi.click(); await p.getByRole('button', { name: 'Ver no glossário' }).click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#tutorial', 'navega para o glossário (modo Glossário da Ajuda)');
  ok(await p.locator('#v-liquidez').evaluate(d => d.open), 'verbete Liquidez aberto'); await shot('verbete');
  // 2. busca sem acento e filtro
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('glossario', {}))); await p.waitForTimeout(400); // a tela antiga continua com a busca própria
  await p.locator('#glos-busca').fill('inflacao'); await p.waitForTimeout(200);
  ok((await p.locator('.glos-lista summary').first().innerText()).startsWith('Inflação'), 'busca sem acento');
  await p.locator('#glos-busca').fill(''); await p.locator('#glos-cat').selectOption('Impostos'); await p.waitForTimeout(200);
  ok(await p.locator('.glos-lista details').count() >= 10, 'filtro por categoria'); await shot('filtro');
  // 3. trilha
  await p.getByRole('tab', { name: 'Trilha do básico' }).click(); await p.waitForTimeout(300); await shot('trilha');
  await p.getByRole('button', { name: 'Começar a trilha' }).click(); await p.waitForTimeout(300);
  for (let k = 0; k < 6; k++) await p.locator('main .glos-passos + section .bt.pri').click();
  await p.waitForTimeout(200); await shot('quiz-antes');
  const fs = p.locator('fieldset.glos-pergunta');
  await fs.nth(0).locator('label').nth(0).click(); await fs.nth(1).locator('label').nth(1).click(); await fs.nth(2).locator('label').nth(0).click();
  await p.waitForTimeout(200); await shot('quiz');
  ok((await fs.nth(0).innerText()).includes('Quase'), 'resposta errada explica'); ok((await fs.nth(1).innerText()).includes('Isso mesmo'), 'resposta certa confirma');
  ok(await p.getByText('Módulo Orçamento concluído.').count() === 1, 'módulo concluído');
  ok((await p.evaluate(() => localStorage.getItem('gaveta-trilha'))).includes('"quiz":true'), 'progresso guardado');
  // 4. guias
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = 'glossario'; }); await p.waitForTimeout(300);
  await p.getByRole('tab', { name: 'Guias', exact: true }).click(); await p.waitForTimeout(300);
  await p.locator('.sanfona summary', { hasText: 'Sair das dívidas' }).click(); await shot('guias');
  await p.locator('details[open] .bt.pri', { hasText: 'Abrir' }).click(); await p.waitForTimeout(400);
  ok((await p.locator('main').innerText()).includes('Bola de neve'), 'guia abre a ferramenta');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('glossario');
    await p.locator('main details.ver-detalhes').first().waitFor({ state: 'attached' });
    
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('glossario');
  }
  // 5. como usar tem o link
  await p.evaluate(() => { location.hash = 'ajuda'; }); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Glossário e guias' }).click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => location.hash) === '#glossario', 'Como usar leva ao glossário');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
