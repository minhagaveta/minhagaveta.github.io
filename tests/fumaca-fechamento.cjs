// Teste de fumaça com interações do Fechamento do mês (aviso do dia 1º, cartão da Visão geral, sugestão aplicada e desfeita, anotação, compartilhar).
// A data do navegador fica fixa em 01/12/2026 para o aviso aparecer (os dados fictícios têm setembro, outubro e novembro de 2026).
// Baseado em tests/fumaca.cjs: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
// Uso: CHROME=/tmp/chromium node tests/fumaca.cjs [pasta-de-imagens|-] tela1 tela2 ...   (sem telas: visita todas do menu)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  await vai('visao');
  ok(await p.getByText('O fechamento de novembro está pronto.').count() === 1, 'aviso do dia 1º na Visão geral');
  ok(await p.locator('section.fech-cartao h2', { hasText: 'Fechamento de novembro' }).count() === 1, 'cartão do fechamento na Visão geral');
  await shot('visao-dia1');
  await p.locator('li.nota', { hasText: 'O fechamento de novembro está pronto.' }).getByRole('button').click(); await p.waitForTimeout(500);
  ok(await p.locator('main h1').first().innerText() === 'Fechamento do mês', 'aviso abre o fechamento');
  ok(await p.getByText(/Em novembro entraram R\$ [\d.]+ e saíram/).count() === 1, 'frase de entradas e saídas');
  ok(await p.locator('.fech-frases li').count() >= 4 && await p.locator('.fech-frases li').count() <= 6, 'de 4 a 6 frases no topo');
  ok(await p.getByText(/Veio acima do normal: Lazer/).count() === 1, 'sem plano, compara com o normal');
  await shot('fechamento-sem-plano');
  await vai('visao');
  ok(await p.getByText('O fechamento de novembro está pronto.').count() === 0, 'aviso some depois de abrir');
  ok(await p.locator('section.fech-cartao').getByRole('button', { name: 'Abrir de novo' }).count() === 1, 'cartão continua nos primeiros dias');
  // Plano por envelopes com um limite baixo para Lazer
  await vai('plano');
  await p.locator('#card-envelopes').getByRole('button', { name: 'Usar este' }).click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Definir envelopes' }).first().click();
  await dlg().getByLabel('Lazer').fill('100,00'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(400);
  await vai('fechamento');
  ok(await p.getByText(/Passou do planejado: Lazer/).count() === 1, 'com envelopes, estouro pelo plano');
  const sug = p.locator('li.sug', { hasText: 'Lazer: passou' });
  ok(await sug.count() === 1, 'sugestão de subir o envelope');
  await sug.getByRole('button').first().click();
  ok(await dlg().getByText(/O envelope de Lazer passa de R\$\s100,00 para/).count() === 1, 'confirmação mostra a mudança');
  await dlg().getByRole('button', { name: 'Aplicar' }).click(); await p.waitForTimeout(400);
  ok(await sug.getByText('Aplicada').count() === 1, 'sugestão aplicada');
  ok(await p.getByText(/Passou do planejado: Lazer/).count() === 1, 'o mês segue comparado com o plano que valia nele');
  await shot('fechamento-aplicada');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await p.waitForTimeout(400);
  ok(await sug.getByText('Aplicada').count() === 0, 'desfazer pelo aviso');
  // Anotação do mês (a mesma do kakebo)
  await p.locator('#fech-nota').fill('Menos delivery.'); await p.getByRole('button', { name: 'Salvar anotação' }).click(); await p.waitForTimeout(400);
  await vai('visao'); await vai('fechamento');
  ok(await p.locator('#fech-nota').inputValue() === 'Menos delivery.', 'anotação salva');
  // Compartilhar: a pessoa vê o texto antes
  await p.getByRole('button', { name: 'Compartilhar resumo' }).click();
  const txt = await dlg().locator('pre').innerText();
  ok(/Entrou: R\$/.test(txt) && !/Lazer/.test(txt), 'texto de compartilhar só com totais');
  await dlg().getByRole('button', { name: 'Fechar' }).click();
  // Outro mês
  await p.getByLabel('Mês fechado').selectOption('2026-10'); await p.waitForTimeout(400);
  ok(await p.getByText(/Em outubro entraram/).count() === 1, 'seletor de mês');
  await shot('fechamento-outubro');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
