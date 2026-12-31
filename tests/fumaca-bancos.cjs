// Teste de interação do guia "Como exportar do seu banco". Uso: CHROME=/tmp/chromium node tests/fumaca-bancos.cjs [pasta]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const shot = async n => shots && p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true });
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
  const ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(450); };
  const hash = () => p.evaluate(() => location.hash);
  // 1. Ferramentas tem o cartão e ele abre a tela
  await ir('ferramentas');
  await p.locator('main article.metodo', { hasText: 'Como exportar do seu banco' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(450);
  ok(await hash() === '#bancos', 'cartão de Ferramentas abre a tela');
  ok((await p.locator('main h1').innerText()).includes('Como exportar do seu banco'), 'título da tela');
  ok(await p.locator('.bancos-lista > details').count() >= 21, 'lista com os bancos'); await shot('lista');
  // 2. busca por apelido abre o banco sozinho
  await p.locator('#bancos-busca').fill('roxinho'); await p.waitForTimeout(150);
  ok(await p.locator('.bancos-lista > details').count() === 1, 'roxinho acha um banco');
  ok((await p.locator('.bancos-lista summary').innerText()).includes('Nubank'), 'roxinho é o Nubank');
  ok(await p.locator('#banco-nubank').evaluate(d => d.open), 'resultado único já vem aberto');
  ok(await p.locator('#banco-nubank a[href^="https://"]').count() >= 1, 'fonte com link https'); await shot('nubank');
  await p.locator('#bancos-busca').fill('cef'); await p.waitForTimeout(150);
  ok((await p.locator('.bancos-lista summary').first().innerText()).includes('Caixa'), 'cef é a Caixa');
  await p.locator('#bancos-busca').fill('bb'); await p.waitForTimeout(150);
  ok((await p.locator('.bancos-lista summary').first().innerText()).includes('Banco do Brasil'), 'bb é o Banco do Brasil');
  ok((await p.locator('#banco-bb').innerText()).includes('Não confirmado'), 'banco sem fonte confirmada diz Não confirmado');
  await p.locator('#bancos-busca').fill('bancoquenaoexiste'); await p.waitForTimeout(150);
  ok(await p.getByText('Nenhum banco com esse nome.').count() === 1, 'busca vazia avisa');
  // 3. balão do glossário no OFX
  await p.getByRole('button', { name: /O que é OFX/ }).first().click();
  const bal = p.locator('dialog.glos-balao'); await bal.waitFor(); ok((await bal.innerText()).includes('OFX'), 'balão explica OFX'); await shot('balao');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  // 4. Importar agora
  await p.locator('#bancos-busca').fill('pagbank'); await p.waitForTimeout(150);
  ok((await p.locator('#banco-pagbank').innerText()).includes('Exportar Extrato'), 'PagBank com os passos');
  await p.locator('#banco-pagbank').getByRole('button', { name: 'Importar agora' }).click(); await p.waitForTimeout(450);
  ok(await hash() === '#importar', 'Importar agora leva à importação');
  // 5. B3 leva para Proventos e IR
  await ir('bancos'); await p.locator('#bancos-busca').fill('b3'); await p.waitForTimeout(150);
  await p.locator('#banco-b3').getByRole('button', { name: 'Importar Movimentação' }).click(); await p.waitForTimeout(450);
  ok(await hash() === '#proventos', 'B3 Movimentação vai para Proventos');
  await ir('bancos'); await p.locator('#bancos-busca').fill('b3'); await p.waitForTimeout(150);
  await p.locator('#banco-b3').getByRole('button', { name: 'Importar Negociação' }).click(); await p.waitForTimeout(450);
  ok(await hash() === '#impostos', 'B3 Negociação vai para IR das ações');
  // Tela enxuta: sem a chave que abre tudo, a busca fica no topo e as explicações começam fechadas.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('bancos'); await p.locator('#bancos-busca').fill('');
  ok(await p.locator('#bancos-busca').isVisible() && await p.locator('main .resumo-tela').count() === 0, 'busca do banco no topo, sem resumo');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 2 && ds.every(d => !d.open)), 'formatos e dicas começam fechados');
  await shot('enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await ir('visao');
  // 6. Não achei meu banco
  await ir('bancos'); await p.locator('#bancos-busca').fill('');
  await p.getByRole('button', { name: 'Colar do banco' }).last().click(); await p.waitForTimeout(450);
  ok(await hash() === '#colar', 'Não achei meu banco leva a Colar do banco');
  // 7. guia no glossário abre a tela
  await ir('glossario'); await p.getByRole('tab', { name: 'Guias', exact: true }).click(); await p.waitForTimeout(300);
  await p.locator('.sanfona summary', { hasText: 'Como exportar do seu banco' }).click();
  await p.locator('details[open] .bt.pri', { hasText: 'Abrir' }).click(); await p.waitForTimeout(450);
  ok(await hash() === '#bancos', 'guia do glossário abre a tela'); await shot('final');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
