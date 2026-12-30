// Teste de fumaça com interações da tela Reserva e metas (criar meta, guardar, desfazer, retirar, reserva no cofrinho).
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
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]');
  await p.evaluate(() => { location.hash = 'metas'; }); await p.waitForTimeout(500);
  ok(await p.getByText('Alcançada com os dados fictícios.').count() > 0, 'dados fictícios não gravam medalha');
  // Criar meta
  await p.getByRole('button', { name: 'Nova meta' }).first().click();
  await dlg().getByLabel('Nome').fill('Viagem'); await dlg().getByLabel('Quanto quer juntar').fill('1.200,00');
  const d = new Date(); d.setMonth(d.getMonth() + 6); await dlg().getByLabel('Até quando (opcional)').fill(d.toISOString().slice(0, 10));
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#app li.cofrinho h3', { hasText: 'Viagem' }).count() === 1, 'meta criada');
  ok(await p.getByText(/por mês, ou cerca de/).count() > 0, 'mostra quanto guardar por mês e por dia');
  // Guardar
  const card = p.locator('li.cofrinho', { hasText: 'Viagem' });
  await card.getByRole('button', { name: 'Guardar', exact: true }).click();
  await dlg().getByLabel('Valor guardado').fill('300'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 900,00.').count() === 1, 'depósito reduz o que falta');
  ok(await p.getByText(/Uma semana guardando/).count() === 1, 'sequência de semanas começa');
  await shot('metas-deposito');
  // Desfazer pelo aviso
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 1.200,00.').count() === 1, 'desfazer pelo aviso remove o depósito');
  // Guardar de novo e desfazer pelo histórico
  await card.getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('1.200,00'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Concluída').count() === 1, 'meta concluída');
  ok(await p.locator('.medalhas li.tem', { hasText: 'Primeira meta concluída' }).count() === 1, 'medalha da primeira meta');
  await card.getByRole('button', { name: 'Retirar' }).click(); await dlg().getByLabel('Valor que saiu').fill('200'); await dlg().getByRole('button', { name: 'Registrar retirada' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 200,00.').count() === 1, 'retirada registrada');
  await card.locator('summary').click(); await card.getByRole('button', { name: /^Desfazer R\$ 200,00/ }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Concluída').count() === 1, 'desfazer pelo histórico');
  // Reserva no cofrinho
  await p.getByRole('button', { name: 'Prefiro registrar no cofrinho' }).click(); await p.waitForTimeout(300);
  await p.locator('#reserva').getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('1.000,00'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#reserva').getByText('R$ 1.000,00').count() > 0, 'cofrinho da reserva conta');
  // Ajustar a reserva: 6 meses e data
  await p.getByRole('button', { name: 'Ajustar a reserva' }).click(); await dlg().getByLabel('Quantos meses de gastos essenciais guardar').selectOption('6');
  await dlg().getByLabel('Até quando quer completar (opcional)').fill(d.toISOString().slice(0, 10)); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText('A meta é de 6 meses. Cada quadrinho é um mês.').count() === 1, 'meses da reserva ajustados');
  ok(await p.locator('#reserva').getByText(/por dia/).count() > 0, 'ritmo da reserva por dia');
  // Excluir meta
  await card.getByRole('button', { name: 'Excluir Viagem' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('li.cofrinho').count() === 0, 'meta excluída');
  await shot('metas-fim');
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(500);
  ok(await p.getByText(/Sua reserva cobre .* de gastos essenciais/).count() > 0, 'bloco na Visão geral');
  await shot('visao-metas');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
