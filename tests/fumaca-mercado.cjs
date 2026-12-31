// Teste de fumaça da tela Mercado: lista de compras, vale, colar o texto de um cupom, conferir, guardar e ver o preço, e o compartilhar do celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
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

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const tem = async (t, n = 1) => (await p.getByText(t).count()) >= n;
  const NOTA = fs.readFileSync(path.join(__dirname, 'mercado.test.js'), 'utf8').match(/const NOTA = `([\s\S]*?)`;/)[1];

  await ir('hub-dinheiro');
  ok(await p.getByText('Mercado e compras', { exact: true }).count() >= 1, 'cartão Mercado e compras na área Dinheiro');
  await ir('mercado');
  ok(await p.locator('main h1', { hasText: 'Mercado' }).count() === 1, 'tela abre');
  ok(await tem('A lista está vazia.'), 'lista vazia com explicação');
  // Lista
  const novo = p.getByLabel('Item para a lista');
  await novo.fill('2 kg banana'); await novo.press('Enter'); await espera();
  await p.getByLabel('Item para a lista').fill('arroz'); await p.getByRole('button', { name: 'Pôr na lista' }).first().click(); await espera();
  await p.getByLabel('Item para a lista').fill('detergente 3'); await p.getByLabel('Item para a lista').press('Enter'); await espera();
  ok(await p.locator('.mc-secao', { hasText: 'Hortifrúti' }).count() === 1 && await p.locator('.mc-secao', { hasText: 'Limpeza' }).count() === 1, 'itens separados por seção');
  ok(await tem('3 itens faltam de 3'), 'contagem da lista');
  // Vale
  await p.getByRole('button', { name: 'Cadastrar vale' }).click();
  await dlg().getByLabel('Nome').fill('Alimentação Alelo'); await dlg().getByLabel('Crédito por mês').fill('800'); await dlg().getByLabel('Dia em que cai').fill('5'); await dlg().getByLabel('Saldo de hoje no cartão').fill('100');
  await dlg().getByRole('button', { name: 'Cadastrar vale' }).click(); await espera();
  ok(await p.locator('.vg-cartao', { hasText: 'Alimentação Alelo' }).getByText(/R\$\s100,00/).count() >= 1, 'vale com saldo de hoje');
  await shot('mercado-lista');
  // Cupom: colar o texto
  await p.getByRole('button', { name: /Ler cupom/ }).click(); await espera();
  await p.getByLabel('Texto da nota').fill(NOTA); await p.getByRole('button', { name: 'Ler os itens' }).click(); await espera();
  ok(await p.locator('main h1', { hasText: 'Conferir o cupom' }).count() === 1, 'tela de conferir');
  ok(await tem(/4 itens, R\$\s60,00/), '4 itens e total com desconto');
  ok(await p.locator('.mc-pag').count() === 2, 'duas formas de pagamento da nota');
  ok(await p.locator('.mc-pag').first().getByLabel('Qual vale').isVisible(), 'vale escolhível');
  await shot('mercado-conferir');
  const antes = await p.evaluate(() => 0); await p.getByLabel('Data da compra').fill('2026-12-31');
  await p.getByRole('button', { name: 'Guardar a compra' }).click(); await espera();
  ok(await p.locator('main h1', { hasText: 'SUPERMERCADO BOA COMPRA LTDA' }).count() === 1, 'compra guardada e aberta');
  ok(await tem(/Alimentação Alelo R\$\s40,00/), 'pagamento com o vale');
  await ir('lancamentos'); await p.getByRole('button', { name: 'Próximo mês' }).first().click(); await espera(); await shot('mercado-lanc'); ok(await p.getByText(/BOA COMPRA/).count() >= 1, 'parte do débito virou lançamento'); void antes;
  await ir('mercado'); if (await p.getByRole('button', { name: 'Voltar ao Mercado' }).count()) { await p.getByRole('button', { name: 'Voltar ao Mercado' }).click(); await espera(); }
  await shot('mercado-vale'); ok(await p.locator('.vg-cartao', { hasText: 'Alimentação Alelo' }).getByText(/R\$\s60,00/).count() >= 1, 'saldo do vale descontou R$ 40');
  ok(await tem('Tirar os pegos'), 'itens do cupom marcados na lista');
  ok(await tem(/Gasto nos cupons/), 'resumo do mês');
  await p.getByLabel('Buscar o preço de um produto').fill('arroz'); await espera();
  ok(await p.locator('.mc-preco', { hasText: 'ARROZ TIO JOAO' }).count() === 1, 'busca de preço');
  await shot('mercado-depois');
  // Tela enxuta: sem a chave que abre tudo, o gasto do mês e a lista ficam no topo e o resto começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('mercado');
  ok(await p.locator('main .resumo-tela .resumo-valor').getByText(/R\$\s60,00/).isVisible() && await p.getByLabel('Item para a lista').isVisible(), 'resumo: gasto do mês, com a lista à vista');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.locator('.vg-cartao').first().isHidden(), 'vales, preços e compras começam fechados');
  await shot('mercado-enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await ir('visao'); await ir('mercado');
  // Excluir e desfazer
  await p.locator('.mc-compra').first().click(); await espera();
  await p.getByRole('button', { name: 'Excluir compra' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  if (await p.getByRole('button', { name: 'Voltar ao Mercado' }).count()) { await p.getByRole('button', { name: 'Voltar ao Mercado' }).click(); await espera(); }
  ok(await p.locator('.vg-cartao', { hasText: 'Alimentação Alelo' }).getByText(/R\$\s100,00/).count() >= 1, 'excluir devolve o saldo do vale');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await p.locator('.mc-compra').count() === 1, 'desfazer a exclusão');
  // Compartilhar o endereço do QR com a Gaveta (sem nuvem: mostra como colar)
  const ch = '31261212345678000190650010000123451123456789';
  await p.evaluate(u => { history.replaceState(null, '', '/?text=' + encodeURIComponent(u)); }, `https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=${ch}|2|1|1|ABC`);
  await p.reload(); await p.waitForTimeout(2000); if (await p.getByLabel(/senha/i).count()) { await p.getByLabel(/senha/i).first().fill(PW); await p.getByRole('button', { name: 'Entrar' }).click(); await p.waitForTimeout(1500); }
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  ok(await tem('Cupom lido'), 'QR compartilhado abre o Mercado');
  ok(await tem(/Nota de MG, 12\/2026/), 'dados da chave');
  await shot('mercado-qr');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
